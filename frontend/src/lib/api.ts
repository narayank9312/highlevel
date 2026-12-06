import { addDoc, collection, doc, getDoc, getDocs, orderBy, query, serverTimestamp, updateDoc, where } from 'firebase/firestore'
import { auth, db } from './firebase'

const functionsBase = import.meta.env.VITE_FUNCTIONS_BASE_URL as string | undefined
const requireDb = () => {
  if (!db || !auth?.currentUser) throw new Error('Sign in and configure Firebase to sync this project.')
  return { db, user: auth.currentUser }
}

export async function listProjects() {
  const { db: firestore, user } = requireDb()
  const projects = await getDocs(query(collection(firestore, 'projects'), where('ownerId', '==', user.uid), where('deletedAt', '==', null), orderBy('updatedAt', 'desc')))
  return projects.docs.map((doc) => ({ id: doc.id, ...(doc.data() as { name: string }) }))
}

export async function createProject(
  name: string,
  locationId: string | null = null,
  files: Array<{ path: string; content: string; language: string }> = [],
) {
  const { db: firestore, user } = requireDb()
  const now = serverTimestamp()
  const doc = await addDoc(collection(firestore, 'projects'), {
    ownerId: user.uid,
    name,
    description: '',
    locationId,
    files: Object.fromEntries(files.map(({ path, content, language }) => [path, { content, language }])),
    deletedAt: null,
    createdAt: now,
    updatedAt: now,
  })
  return { id: doc.id, name }
}

export async function loadProjectFiles(projectId: string) {
  const { db: firestore } = requireDb()
  const project = await getDoc(doc(firestore, 'projects', projectId))
  if (!project.exists()) throw new Error('Project not found')
  return project.data().files as Record<string, { content: string; language: string }>
}

export async function softDeleteProject(projectId: string) {
  const { db: firestore } = requireDb()
  await updateDoc(doc(firestore, 'projects', projectId), {
    deletedAt: new Date(),
    updatedAt: serverTimestamp(),
  })
}

export async function setProjectLocation(projectId: string, locationId: string | null) {
  const { db: firestore } = requireDb()
  await updateDoc(doc(firestore, 'projects', projectId), {
    locationId,
    updatedAt: serverTimestamp(),
  })
}

export async function saveProjectFile(projectId: string, path: string, content: string) {
  if (!functionsBase) {
    const { db: firestore, user } = requireDb()
    const projectRef = doc(firestore, 'projects', projectId)
    const project = await getDoc(projectRef)
    if (!project.exists() || project.data().ownerId !== user.uid) throw new Error('Project not found')
    const files = project.data().files as Record<string, { content: string; language: string }>
    files[path] = { content, language: path.split('.').pop() ?? 'text' }
    await updateDoc(projectRef, { files, updatedAt: serverTimestamp() })
    return
  }
  const token = await auth?.currentUser?.getIdToken()
  const response = await fetch(`${functionsBase}/saveFile`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ projectId, path, content }),
  })
  if (!response.ok) throw new Error((await response.json()).error || 'File save failed')
}

export type ProjectSnapshot = {
  id: string
  summary: string
  createdAt: string | null
  files: Record<string, { content: string; language: string }>
}

export async function listSnapshots(projectId: string): Promise<ProjectSnapshot[]> {
  if (!functionsBase || !auth?.currentUser) return []
  const token = await auth.currentUser.getIdToken()
  const response = await fetch(`${functionsBase}/snapshots?projectId=${encodeURIComponent(projectId)}`, {
    headers: { Authorization: `Bearer ${token}` },
  })
  if (!response.ok) throw new Error('Could not load version history')
  const data = await response.json() as { snapshots: ProjectSnapshot[] }
  return data.snapshots
}

export async function restoreProjectSnapshot(projectId: string, snapshotId: string) {
  if (!functionsBase || !auth?.currentUser) throw new Error('Sign in to restore a snapshot.')
  const token = await auth.currentUser.getIdToken()
  const response = await fetch(`${functionsBase}/restoreSnapshot`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ projectId, snapshotId }),
  })
  const data = await response.json()
  if (!response.ok) throw new Error(data.error || 'Could not restore the snapshot')
  return data.files as Record<string, { content: string; language: string }>
}

export async function getHighLevelStatus() {
  if (!functionsBase || !auth?.currentUser) return { connected: false }
  const token = await auth.currentUser.getIdToken()
  const response = await fetch(`${functionsBase}/highLevelStatus`, { headers: { Authorization: `Bearer ${token}` } })
  if (!response.ok) return { connected: false }
  return response.json() as Promise<{ connected: boolean; locationName?: string; locationId?: string }>
}

export async function getPreviewToken() {
  return auth?.currentUser?.getIdToken() ?? Promise.resolve(null)
}

export const functionsUrl = functionsBase ?? ''

export async function startHighLevelOAuth() {
  if (!functionsBase || !auth?.currentUser) throw new Error('Configure Firebase and sign in to connect HighLevel.')
  const token = await auth.currentUser.getIdToken()
  const response = await fetch(`${functionsBase}/highLevelOAuthStart`, { method: 'POST', headers: { Authorization: `Bearer ${token}` } })
  const data = await response.json()
  if (!response.ok) throw new Error(data.error || 'HighLevel OAuth is not configured.')
  return data.url as string
}

export type GenerationEvent =
  | { type: 'token'; text: string }
  | { type: 'file'; path: string; content: string }
  | { type: 'complete'; summary?: string }
  | { type: 'error'; message: string }

export async function generateStream(
  input: { projectId: string; prompt: string },
  onEvent: (event: GenerationEvent) => void,
) {
  if (!functionsBase || !auth?.currentUser) throw new Error('Configure Firebase to enable AI generation.')
  const token = await auth.currentUser.getIdToken()
  const response = await fetch(`${functionsBase}/generate`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', Accept: 'text/event-stream' },
    body: JSON.stringify(input),
  })
  if (!response.ok || !response.body) {
    const error = await response.json().catch(() => ({ error: 'Could not start generation' }))
    throw new Error(error.error)
  }
  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })
    const chunks = buffer.split('\n\n')
    buffer = chunks.pop() ?? ''
    for (const chunk of chunks) {
      const data = chunk.split('\n').filter((line) => line.startsWith('data:')).map((line) => line.slice(5).trim()).join('\n')
      if (!data) continue
      const event = JSON.parse(data) as GenerationEvent
      onEvent(event)
      if (event.type === 'error') throw new Error(event.message)
    }
  }
}
