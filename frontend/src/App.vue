<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut } from 'firebase/auth'
import { VueMonacoEditor } from '@guolao/vue-monaco-editor'
import {
  Activity, ArrowLeft, ArrowUpRight, Bell, BookOpen, Eye, EyeOff,
  Check, ChevronDown, ChevronLeft, ChevronRight, CircleHelp, Code2, Command,
  Copy, ExternalLink, FileCode2, FileJson, FileText, Globe2, History, LayoutDashboard,
  Link2, LoaderCircle, LockKeyhole, MoreHorizontal, PanelLeftClose,
  PanelRightClose, Play, Plus, RefreshCw, Send, Sparkles,
  WandSparkles, X,
} from '@lucide/vue'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { auth, isFirebaseConfigured } from '@/lib/firebase'
import { createProject, functionsUrl, generateStream, getHighLevelStatus, getPreviewToken, listProjects, listSnapshots, loadProjectFiles, restoreProjectSnapshot, saveProjectFile, setProjectLocation, softDeleteProject, startHighLevelOAuth, type ProjectSnapshot } from '@/lib/api'

type ProjectFile = { path: string; content: string; language: string }
type ChatMessage = { role: 'assistant' | 'user'; text: string; time: string }

const files = ref<ProjectFile[]>([
  { path: 'src/App.vue', language: 'vue', content: `<script setup lang="ts">
import { ref, computed } from 'vue'
import { Search, CalendarDays, ArrowRight, ArrowUpRight, MoreHorizontal, RefreshCw } from '@lucide/vue'

const search = ref('')
const contacts = ref([
  { name: 'Olivia Rhye', email: 'olivia@acme.com', company: 'Acme Inc.', status: 'Lead', initials: 'OR', color: '#f4ddc8' },
  { name: 'Phoenix Baker', email: 'phoenix@acme.com', company: 'Acme Inc.', status: 'Customer', initials: 'PB', color: '#d9d9f3' },
  { name: 'Lana Steiner', email: 'lana@acme.com', company: 'Vertex Studio', status: 'Lead', initials: 'LS', color: '#dbf0df' },
  { name: 'Demi Wilkinson', email: 'demi@acme.com', company: 'Cloudline', status: 'Customer', initials: 'DW', color: '#f2e0d5' },
  { name: 'Candice Wu', email: 'candice@acme.com', company: 'Brightside', status: 'Lead', initials: 'CW', color: '#dcecf4' },
])

const filteredContacts = computed(() => contacts.value.filter((contact) =>
  contact.name.toLowerCase().includes(search.value.toLowerCase()) ||
  contact.email.toLowerCase().includes(search.value.toLowerCase())))
<\/script>

<template>
  <main class="dashboard">
    <header class="dashboard-header">
      <div class="welcome"><div class="welcome-icon">✳</div><div><strong>Good morning, Alex</strong><span>Here's what's happening with your contacts today.</span></div></div>
      <button class="primary-button">＋ Add contact</button>
    </header>
    <section class="stats">
      <article class="stat-card"><span>Total contacts</span><strong>2,420</strong><small class="positive">↗ 12.8% <i>vs last month</i></small><div class="sparkline blue">▁▂▁▃▂▄▃▅▃▆▅▇</div></article>
      <article class="stat-card"><span>New this month</span><strong>186</strong><small class="positive">↗ 8.2% <i>vs last month</i></small><div class="sparkline green">▁▂▃▂▄▃▄▅▆▄▆▇</div></article>
      <article class="stat-card"><span>Open conversations</span><strong>24</strong><small class="neutral">↗ 3.1% <i>vs last month</i></small><div class="sparkline violet">▁▃▂▄▃▅▂▄▃▆▅▆</div></article>
      <article class="stat-card"><span>Appointments booked</span><strong>38</strong><small class="positive">↗ 16.4% <i>vs last month</i></small><div class="sparkline orange">▂▁▃▂▅▃▄▆▄▅▆▇</div></article>
    </section>
    <section class="contact-card">
      <div class="contact-heading"><div><h2>Recent contacts</h2><p>A snapshot of your newest contacts.</p></div><div class="contact-actions"><label class="search-input"><Search :size="15" /><input v-model="search" placeholder="Search contacts" /></label><button class="subtle-button">View all <ArrowUpRight :size="14" /></button></div></div>
      <table><thead><tr><th>NAME</th><th>COMPANY</th><th>STATUS</th><th>ADDED</th><th></th></tr></thead><tbody>
        <tr v-for="(contact, index) in filteredContacts" :key="contact.email"><td><div class="person"><span class="avatar" :style="{ background: contact.color }">{{ contact.initials }}</span><span><b>{{ contact.name }}</b><small>{{ contact.email }}</small></span></div></td><td>{{ contact.company }}</td><td><span class="status-pill" :class="contact.status.toLowerCase()">{{ contact.status }}</span></td><td>{{ ['2 hours ago', 'Yesterday', 'Yesterday', 'Jun 12, 2026', 'Jun 11, 2026'][index] }}</td><td><MoreHorizontal :size="17" /></td></tr>
      </tbody></table>
      <footer class="table-footer"><span>Showing <b>{{ filteredContacts.length }}</b> of 2,420 contacts</span><div><button disabled>Previous</button><button>Next <ArrowRight :size="13" /></button></div></footer>
    </section>
    <section class="appointment-card"><div class="appointment-title"><div class="calendar-icon"><CalendarDays :size="17" /></div><div><h2>Upcoming appointments</h2><p>Your next scheduled meetings.</p></div><button class="subtle-button">See calendar <ArrowUpRight :size="14" /></button></div><div class="appointment-list"><div class="appointment"><div class="appointment-time"><b>10:30</b><small>AM</small></div><span class="appointment-line"></span><div class="appointment-person"><span class="mini-avatar purple">MW</span><div><b>Marketing strategy call</b><small>Marcus Webb · Today, June 16</small></div></div><span class="confirmed">Confirmed</span></div><div class="appointment"><div class="appointment-time"><b>1:00</b><small>PM</small></div><span class="appointment-line"></span><div class="appointment-person"><span class="mini-avatar yellow">SC</span><div><b>Discovery call</b><small>Sofia Chen · Today, June 16</small></div></div><span class="confirmed">Confirmed</span></div></div></section>
    <div class="preview-note"><span class="live-dot"></span><span id="preview-status">Connected to HighLevel · Live CRM data</span><button>Refresh <RefreshCw :size="11" /></button></div>
  </main>` },
  { path: 'src/api/highlevel.ts', language: 'typescript', content: `// Generated integration — OAuth tokens remain server-side; Firebase ID tokens authorize the proxy.
import { getAuth } from 'firebase/auth'

async function request<T>(resource: string, options: { query?: Record<string, string>; body?: unknown } = {}) {
  const token = await getAuth().currentUser?.getIdToken()
  if (!token) throw new Error('Sign in before loading HighLevel data.')
  const query = new URLSearchParams(options.query)
  const response = await fetch(\`/api/highlevel/\${resource}\${query.size ? \`?\${query}\` : ''}\`, {
    method: options.body ? 'POST' : 'GET',
    headers: { Authorization: \`Bearer \${token}\`, ...(options.body ? { 'Content-Type': 'application/json' } : {}) },
    body: options.body ? JSON.stringify(options.body) : undefined,
  })
  if (!response.ok) throw new Error((await response.json()).error ?? 'HighLevel request failed')
  return response.json() as Promise<T>
}

export const getContacts = (query = '') =>
  request('contacts', { body: { action: 'search', limit: 20, query } })
export const createContact = (contact: Record<string, unknown>) =>
  request('contacts', { body: { action: 'create', contact } })
export const updateContact = (contactId: string, contact: Record<string, unknown>) =>
  request('contacts', { body: { action: 'update', contactId, contact } })
export const getConversations = (limit = 10) =>
  request('conversations', { query: { limit: String(limit) } })
export const getConversationMessages = (conversationId: string) =>
  request('conversations', { query: { conversationId } })
export const sendMessage = (contactId: string, message: string) =>
  request('conversations', { body: { action: 'send', contactId, message, type: 'SMS' } })
export const getAppointments = (calendarId: string, startTime = Date.now(), endTime = startTime + 30 * 24 * 60 * 60 * 1000) =>
  request('appointments', { query: { calendarId, startTime: String(startTime), endTime: String(endTime) } })
export const getCalendarAvailability = (calendarId: string, startDate: number, endDate: number) =>
  request('availability', { query: { calendarId, startDate: String(startDate), endDate: String(endDate) } })
export const getCalendars = () =>
  request('calendars')` },
  { path: 'src/styles.css', language: 'css', content: `:root { font-family: Inter, sans-serif; color: #24252b; background: #fbfbfc; }\n* { box-sizing: border-box; }\nbutton { font: inherit; cursor: pointer; }\n.dashboard { padding: 30px 34px 22px; max-width: 1200px; margin: 0 auto; }\n.dashboard-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 23px; }\n.welcome { display: flex; gap: 12px; align-items: center; }\n.welcome-icon { width: 38px; height: 38px; border-radius: 12px; background: #eff0ff; color: #5c5ce2; display: grid; place-items: center; font-size: 21px; }\n.welcome strong { display: block; font-size: 16px; } .welcome span { display: block; margin-top: 4px; font-size: 12px; color: #858793; }\n.stats { display: grid; grid-template-columns: repeat(4, 1fr); gap: 13px; }\n.stat-card, .contact-card, .appointment-card { background: white; border: 1px solid #ededf0; border-radius: 10px; }\n.stat-card { height: 126px; padding: 16px; position: relative; overflow: hidden; }\n.stat-card > span { color: #82838d; font-size: 11px; } .stat-card strong { display: block; font-size: 25px; letter-spacing: -.8px; margin-top: 8px; }\n.stat-card small { font-size: 10px; } .stat-card small i { font-style: normal; color: #9b9ca4; margin-left: 3px; }\n.positive { color: #25a777; } .neutral { color: #7779c9; }\n.sparkline { position: absolute; right: 12px; bottom: 13px; font-size: 23px; letter-spacing: -4px; font-weight: 600; opacity: .72; } .blue { color: #7e87ee; } .green { color: #53c19a; } .violet { color: #a18be3; } .orange { color: #ecaa70; }\n.contact-card { margin-top: 15px; padding: 18px 18px 0; }\n.contact-heading, .appointment-title { display: flex; align-items: center; justify-content: space-between; }\nh2 { margin: 0; font-size: 13px; letter-spacing: -.15px; } .contact-heading p, .appointment-title p { margin: 5px 0 0; font-size: 10px; color: #8b8c96; }\n.contact-actions { display: flex; gap: 8px; align-items: center; } .search-input { display: flex; align-items: center; gap: 7px; border: 1px solid #e8e8ec; border-radius: 6px; padding: 7px 9px; color: #9a9ba4; }\n.search-input input { width: 110px; border: 0; outline: 0; font-size: 10px; color: #333; } .subtle-button { display: inline-flex; align-items: center; gap: 5px; background: white; border: 1px solid #e8e8ec; padding: 7px 9px; border-radius: 6px; font-size: 10px; color: #555762; }\n.primary-button { background: #5f5ce2; border: 0; color: white; border-radius: 6px; padding: 9px 12px; font-size: 11px; }\ntable { width: 100%; border-collapse: collapse; margin-top: 17px; font-size: 10px; color: #6e6f79; } th { color: #9b9ca5; font-size: 8px; letter-spacing: .65px; text-align: left; font-weight: 600; padding: 9px 7px; border-bottom: 1px solid #f0f0f2; } td { padding: 10px 7px; border-bottom: 1px solid #f3f3f5; } tr:last-child td { border: 0; } td:last-child { width: 24px; color: #a3a4ad; }\n.person { display: flex; align-items: center; gap: 8px; } .avatar { width: 27px; height: 27px; border-radius: 50%; display: grid; place-items: center; color: #444; font-size: 8px; font-weight: 600; } .person b { color: #34353c; font-size: 10px; font-weight: 550; } .person small { display: block; color: #9b9ca5; margin-top: 3px; font-size: 9px; }\n.status-pill { border-radius: 12px; padding: 4px 8px; font-size: 9px; } .status-pill.lead { color: #9a6b24; background: #fff5df; } .status-pill.customer { color: #328767; background: #e9f7f0; }\n.table-footer { display: flex; justify-content: space-between; align-items: center; border-top: 1px solid #f1f1f3; padding: 10px 0; color: #999aa3; font-size: 9px; } .table-footer b { color: #63646e; } .table-footer div { display: flex; gap: 7px; } .table-footer button { display: flex; align-items: center; gap: 3px; background: white; border: 1px solid #e7e7eb; border-radius: 5px; padding: 5px 7px; color: #62636c; font-size: 9px; } .table-footer button:disabled { opacity: .45; }\n.appointment-card { margin-top: 14px; padding: 16px 18px 4px; } .appointment-title { justify-content: initial; gap: 10px; } .appointment-title > .subtle-button { margin-left: auto; } .calendar-icon { width: 30px; height: 30px; border-radius: 8px; display: grid; place-items: center; background: #f0efff; color: #7770d8; }\n.appointment { display: flex; align-items: center; gap: 12px; padding: 11px 2px; border-top: 1px solid #f2f2f4; margin-top: 10px; } .appointment-time { width: 37px; text-align: right; color: #33343b; font-size: 10px; } .appointment-time small { display: block; font-size: 8px; color: #9b9ca5; } .appointment-line { height: 29px; width: 2px; background: #e5e3fa; margin-left: 1px; } .appointment-person { display: flex; align-items: center; gap: 8px; flex: 1; } .mini-avatar { width: 24px; height: 24px; display: grid; place-items: center; border-radius: 50%; font-size: 8px; } .mini-avatar.purple { background: #e8e2fa; color: #6955a7; } .mini-avatar.yellow { background: #faedce; color: #9a7223; } .appointment-person b { display: block; font-size: 10px; color: #41424a; font-weight: 550; } .appointment-person small { display: block; margin-top: 3px; font-size: 9px; color: #999aa3; } .confirmed { color: #429978; background: #edf8f2; border-radius: 12px; padding: 4px 8px; font-size: 8px; }\n.preview-note { display: flex; align-items: center; gap: 6px; margin-top: 12px; font-size: 9px; color: #777984; } .live-dot { width: 6px; height: 6px; background: #37bd88; border-radius: 50%; } .preview-note button { display: flex; align-items: center; gap: 4px; margin-left: auto; background: transparent; border: 0; font-size: 9px; color: #757680; }\n@media(max-width:760px) { .dashboard { padding: 18px; } .stats { grid-template-columns: repeat(2, 1fr); } .contact-heading { align-items: flex-start; flex-direction: column; gap: 12px; } .contact-actions { width: 100%; } .search-input { flex: 1; } .search-input input { width: 100%; } table th:nth-child(2), table td:nth-child(2), table th:nth-child(4), table td:nth-child(4) { display: none; } }` },
  { path: 'README.md', language: 'markdown', content: `# HighLevel Contact Workspace\n\nA generated dashboard powered by the HighLevel Contacts, Conversations, and Calendars APIs.\n\n## Integration\nRequests are sent to the Genesis server proxy so OAuth tokens stay out of the browser. Configure a HighLevel connection in the workspace to show live account data.` },
])
const selectedPath = ref('src/App.vue')
const activeFile = computed(() => files.value.find((file) => file.path === selectedPath.value) ?? files.value[0]!)
const isAiGenerationEnabled = import.meta.env.VITE_AI_GENERATION_ENABLED === 'true'
const messages = ref<ChatMessage[]>([
  { role: 'assistant', text: 'Welcome to the Genesis demo. Try the sample workspace, edit a file, or ask for a simulated update. Live AI generation and HighLevel OAuth aren’t enabled on this demo link yet.', time: '10:42 AM' },
])
const demoContacts = ref([
  { firstName: 'Olivia', lastName: 'Rhye', email: 'olivia@acme.com', companyName: 'Acme Inc.', tags: ['Lead'] },
  { firstName: 'Phoenix', lastName: 'Baker', email: 'phoenix@acme.com', companyName: 'Acme Inc.', tags: ['Customer'] },
  { firstName: 'Lana', lastName: 'Steiner', email: 'lana@acme.com', companyName: 'Vertex Studio', tags: ['Lead'] },
  { firstName: 'Demi', lastName: 'Wilkinson', email: 'demi@acme.com', companyName: 'Cloudline', tags: ['Customer'] },
  { firstName: 'Candice', lastName: 'Wu', email: 'candice@acme.com', companyName: 'Brightside', tags: ['Lead'] },
])
const input = ref('')
const isGenerating = ref(false)
const isConnected = ref(false)
const locationName = ref('')
const highLevelLocationId = ref('')
const isSignedIn = ref(false)
const authReady = ref(!auth)
const continueAsDemo = ref(false)
const userEmail = ref('')
const projectName = ref('Client CRM dashboard')
const projectId = ref('')
const projectList = ref<string[]>(['Client CRM dashboard', 'Lead follow-up assistant', 'Appointment insights'])
const projectIds = ref<Record<string, string>>({})
const projectMenuOpen = ref(false)
const workspaceMenuOpen = ref(false)
const sidebarCollapsed = ref(false)
const showConnectModal = ref(false)
const showHistory = ref(false)
const snapshotItems = ref<ProjectSnapshot[]>([])
const showAuthModal = ref(false)
const authMode = ref<'signin' | 'signup'>('signup')
const authEmail = ref('')
const authPassword = ref('')
const showPassword = ref(false)
const authError = ref('')
const authBusy = ref(false)
const toast = ref('')
const profileMenuOpen = ref(false)
const aiBillingNotice = ref('')
const showAuthGate = computed(() => Boolean(auth) && authReady.value && !isSignedIn.value && !continueAsDemo.value)
const previewNonce = ref(0)
const previewFrame = ref<HTMLIFrameElement | null>(null)
const showContactModal = ref(false)
const contactDraft = ref({ firstName: '', lastName: '', email: '', companyName: '' })
const isSavingContact = ref(false)
const activeSection = ref<'overview' | 'builder' | 'integrations'>('builder')
const previewMode = ref<'preview' | 'code'>('preview')
const isMobilePreview = ref(false)
const generationDraft = ref('')
const editorOptions = { minimap: { enabled: false }, fontSize: 12, fontFamily: 'JetBrains Mono, SFMono-Regular, Menlo, monospace', lineNumbers: 'on' as const, scrollBeyondLastLine: false, automaticLayout: true, padding: { top: 16 }, wordWrap: 'on' as const, renderLineHighlight: 'gutter' as const, overviewRulerBorder: false }
const liveEditorOptions = computed(() => ({ ...editorOptions, readOnly: isGenerating.value }))
const editorValue = computed({
  get: () => isGenerating.value && generationDraft.value ? generationDraft.value : activeFile.value.content,
  set: (value: string) => {
    if (isGenerating.value) generationDraft.value = value
    else changeFileContent(value)
  },
})

const fileIcon = (path: string) => path.endsWith('.vue') ? FileCode2 : path.endsWith('.ts') ? Code2 : path.endsWith('.css') ? FileText : FileJson
const toastMessage = (message: string) => { toast.value = message; window.setTimeout(() => { toast.value = '' }, 3200) }
function copyText(text: string) {
  void navigator.clipboard?.writeText(text)
  toastMessage('Copied to clipboard')
}

onMounted(async () => {
  window.addEventListener('message', handlePreviewMessage)
  const params = new URLSearchParams(window.location.search)
  if (params.get('highlevel') === 'connected') toastMessage('HighLevel location connected')
  if (params.get('highlevel_error')) toastMessage(params.get('highlevel_error') ?? 'HighLevel connection failed')
  if (params.has('highlevel') || params.has('highlevel_error')) {
    window.history.replaceState({}, '', window.location.pathname)
  }
  if (auth) {
    auth.onAuthStateChanged(async (user) => {
      authReady.value = true
      isSignedIn.value = !!user
      userEmail.value = user?.email ?? ''
      if (!user) return
      try {
        const projects = await listProjects()
        if (projects.length) {
          projectList.value = projects.map((item) => item.name)
          projectIds.value = Object.fromEntries(projects.map((item) => [item.name, item.id]))
          projectName.value = projects[0]!.name
          projectId.value = projects[0]!.id
          const storedFiles = await loadProjectFiles(projectId.value)
          if (Object.keys(storedFiles).length) {
            files.value = Object.entries(storedFiles).map(([path, file]) => ({ path, content: file.content, language: file.language }))
            selectedPath.value = files.value[0]?.path ?? ''
          }
        }
        const status = await getHighLevelStatus()
        isConnected.value = status.connected
        locationName.value = status.locationName ?? ''
        highLevelLocationId.value = status.locationId ?? ''
        if (projectId.value && status.locationId) await setProjectLocation(projectId.value, status.locationId)
        previewNonce.value++
      } catch { /* Local first-run workspace stays usable without backend setup. */ }
    })
  }
})

onBeforeUnmount(() => window.removeEventListener('message', handlePreviewMessage))

async function submitAuth() {
  if (!auth || !isFirebaseConfigured) {
    authError.value = 'Add your Firebase web app settings to frontend/.env.local first.'
    return
  }
  authBusy.value = true
  authError.value = ''
  try {
    if (authMode.value === 'signup') await createUserWithEmailAndPassword(auth, authEmail.value, authPassword.value)
    else await signInWithEmailAndPassword(auth, authEmail.value, authPassword.value)
    showAuthModal.value = false
    authPassword.value = ''
    toastMessage(authMode.value === 'signup' ? 'Your account is ready' : 'Welcome back')
  } catch (error) {
    authError.value = error instanceof Error ? error.message.replace('Firebase: ', '') : 'Could not sign in.'
  } finally {
    authBusy.value = false
  }
}

function handleProfileClick() {
  if (!isSignedIn.value) {
    showAuthModal.value = true
    return
  }
  profileMenuOpen.value = !profileMenuOpen.value
}

async function logout() {
  if (!auth) return
  try {
    await signOut(auth)
    profileMenuOpen.value = false
    projectId.value = ''
    toastMessage('You are signed out')
  } catch (error) {
    toastMessage(error instanceof Error ? error.message : 'Could not sign out')
  }
}

async function sendPreviewAuth(frame: HTMLIFrameElement | null) {
  if (!frame?.contentWindow) return
  const token = await getPreviewToken()
  if (!token || !functionsUrl) {
    postPreviewData(frame, demoContacts.value, [])
    return
  }
  try {
    const headers = { Authorization: `Bearer ${token}` }
    const [contactsResponse, calendarsResponse] = await Promise.all([
      fetch(`${functionsUrl}/highLevelProxy?resource=contacts&limit=5`, { headers }).catch(() => null),
      fetch(`${functionsUrl}/highLevelProxy?resource=calendars`, { headers }).catch(() => null),
    ])
    if (!contactsResponse?.ok) return
    const result = await contactsResponse.json() as { contacts?: Record<string, unknown>[]; data?: { contacts?: Record<string, unknown>[] } }
    const contacts = result.contacts ?? result.data?.contacts ?? []
    const safeContacts = contacts.slice(0, 5).map((contact) => ({
      firstName: String(contact.firstName ?? ''),
      lastName: String(contact.lastName ?? ''),
      name: String(contact.name ?? ''),
      email: String(contact.email ?? ''),
      companyName: String(contact.companyName ?? ''),
      tags: Array.isArray(contact.tags) ? contact.tags.slice(0, 2).map(String) : [],
    }))
    demoContacts.value = safeContacts.map((contact) => ({
      firstName: contact.firstName,
      lastName: contact.lastName,
      email: contact.email,
      companyName: contact.companyName,
      tags: contact.tags,
    }))
    let safeAppointments: Record<string, string>[] = []
    let calendarId = ''
    if (calendarsResponse?.ok) {
      const calendarResult = await calendarsResponse.json() as { calendars?: Record<string, unknown>[]; data?: { calendars?: Record<string, unknown>[] } }
      const calendars = calendarResult.calendars ?? calendarResult.data?.calendars ?? []
      calendarId = String(calendars[0]?.id ?? calendars[0]?.calendarId ?? '')
    }
    const appointmentsResponse = calendarId
      ? await fetch(`${functionsUrl}/highLevelProxy?resource=appointments&calendarId=${encodeURIComponent(calendarId)}&limit=5`, { headers }).catch(() => null)
      : null
    if (appointmentsResponse?.ok) {
      const appointmentResult = await appointmentsResponse.json() as { events?: Record<string, unknown>[]; appointments?: Record<string, unknown>[]; data?: { events?: Record<string, unknown>[] } }
      safeAppointments = (appointmentResult.events ?? appointmentResult.appointments ?? appointmentResult.data?.events ?? []).slice(0, 5).map((appointment) => ({
        title: String(appointment.title ?? appointment.name ?? 'Appointment'),
        startTime: String(appointment.startTime ?? appointment.start ?? appointment.date ?? ''),
        contactName: String(appointment.contactName ?? (appointment.contact as Record<string, unknown> | undefined)?.name ?? 'HighLevel contact'),
        status: String(appointment.appointmentStatus ?? appointment.status ?? 'Scheduled'),
      }))
    }
    postPreviewData(frame, safeContacts, safeAppointments)
  } catch { /* The preview remains on sample data if the CRM request fails. */ }
}

function postPreviewData(
  frame: HTMLIFrameElement,
  contacts: unknown[],
  appointments: unknown[],
) {
  // Vue refs/proxies are not structured-cloneable; send plain serializable data to the sandbox.
  const payload = JSON.parse(JSON.stringify({
    type: 'genesis-data',
    contacts,
    appointments,
  }))
  frame.contentWindow?.postMessage(payload, '*')
}

function handlePreviewMessage(event: MessageEvent) {
  if (event.source !== previewFrame.value?.contentWindow || event.data?.type !== 'genesis-action') return
  const action = event.data.action
  if (action === 'add-contact') {
    contactDraft.value = { firstName: '', lastName: '', email: '', companyName: '' }
    showContactModal.value = true
  } else if (action === 'view-contacts') {
    toastMessage('Showing the latest contacts in this preview')
  } else if (action === 'view-calendar') {
    toastMessage('Upcoming appointments are shown below the contact list')
  } else if (action === 'refresh-preview') {
    void sendPreviewAuth(previewFrame.value)
  } else if (action === 'contact-details') {
    toastMessage('Contact details are available from the HighLevel CRM')
  } else if (action === 'pagination') {
    toastMessage('Showing the latest 5 contacts in this preview')
  } else if (action === 'export-contacts') {
    const csv = ['First name,Last name,Email,Company', ...demoContacts.value.map((contact) =>
      [contact.firstName, contact.lastName, contact.email, contact.companyName].map((value) => `"${value.replaceAll('"', '""')}"`).join(','))].join('\n')
    const link = document.createElement('a')
    link.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }))
    link.download = 'highlevel-contacts.csv'
    link.click()
    URL.revokeObjectURL(link.href)
    toastMessage('Contacts exported')
  }
}

function navTo(section: 'overview' | 'builder' | 'integrations') {
  activeSection.value = section
  if (section === 'integrations') showConnectModal.value = true
  else if (section === 'overview') toastMessage('Project overview selected')
}

async function submitContact() {
  if (!contactDraft.value.firstName.trim() || !contactDraft.value.email.trim()) return
  isSavingContact.value = true
  try {
    const token = await getPreviewToken()
    if (token && functionsUrl) {
      const response = await fetch(`${functionsUrl}/highLevelProxy?resource=contacts`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'create', contact: contactDraft.value }),
      })
      if (!response.ok) {
        const error = await response.json().catch(() => ({ error: 'Could not create contact' }))
        throw new Error(error.error)
      }
    }
    demoContacts.value = [structuredClone({ ...contactDraft.value, tags: ['Lead'] }), ...demoContacts.value].slice(0, 5)
    if (previewFrame.value) postPreviewData(previewFrame.value, demoContacts.value, [])
    showContactModal.value = false
    toastMessage(token ? 'Contact added to HighLevel' : 'Contact added to demo data')
  } catch (error) {
    toastMessage(error instanceof Error ? error.message : 'Could not add contact')
  } finally {
    isSavingContact.value = false
  }
}

function changeFileContent(value: string | undefined) {
  const file = files.value.find((item) => item.path === selectedPath.value)
  if (file && value !== undefined) file.content = value
}

async function connectHighLevel() {
  if (!functionsUrl) {
    showConnectModal.value = false
    toastMessage('HighLevel OAuth is unavailable in this demo deployment.')
    return
  }
  try {
    const url = await startHighLevelOAuth()
    window.location.href = url
  } catch (error) {
    toastMessage(error instanceof Error ? error.message : 'Could not start HighLevel connection')
  }
}

async function newProject() {
  const name = `Untitled project ${projectList.value.length + 1}`
  projectList.value.unshift(name)
  projectName.value = name
  projectId.value = ''
  if (isSignedIn) {
    try {
      const project = await createProject(name, highLevelLocationId.value || null, files.value)
      projectId.value = project.id
      projectIds.value[name] = project.id
    } catch { toastMessage('Project created locally. Connect Firebase to sync it.') }
  }
  toastMessage('New project ready')
}

async function chooseProject(name: string) {
  projectName.value = name
  projectId.value = projectIds.value[name] ?? ''
  if (!projectId.value || !isSignedIn) return
  try {
    const storedFiles = await loadProjectFiles(projectId.value)
    if (Object.keys(storedFiles).length) {
      files.value = Object.entries(storedFiles).map(([path, file]) => ({ path, content: file.content, language: file.language }))
      selectedPath.value = files.value[0]?.path ?? ''
      previewNonce.value++
    }
  } catch { toastMessage('Could not load this project’s files') }
}

async function removeCurrentProject() {
  if (!projectId.value) {
    toastMessage('Sign in and sync the project before deleting it.')
    return
  }
  try {
    await softDeleteProject(projectId.value)
    delete projectIds.value[projectName.value]
    projectList.value = projectList.value.filter((name) => name !== projectName.value)
    projectName.value = projectList.value[0] ?? 'New project'
    projectId.value = projectIds.value[projectName.value] ?? ''
    toastMessage('Project moved to trash')
  } catch (error) {
    toastMessage(error instanceof Error ? error.message : 'Could not delete this project')
  }
}

async function sendPrompt() {
  const prompt = input.value.trim()
  if (!prompt || isGenerating.value) return
  messages.value.push({ role: 'user', text: prompt, time: new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) })
  input.value = ''
  isGenerating.value = true
  generationDraft.value = ''
  const assistant = ref('')
  messages.value.push({ role: 'assistant', text: '', time: 'Now' })
  try {
    if (isSignedIn && projectId.value && isFirebaseConfigured && functionsUrl && isAiGenerationEnabled) {
      await generateStream({ projectId: projectId.value, prompt }, (event) => {
        if (event.type === 'token') {
          assistant.value += event.text
          generationDraft.value += event.text
          messages.value[messages.value.length - 1]!.text = assistant.value
        } else if (event.type === 'file') {
          const existing = files.value.find((file) => file.path === event.path)
          if (existing) existing.content = event.content
          else files.value.push({ path: event.path, content: event.content, language: event.path.split('.').pop() ?? 'text' })
          selectedPath.value = event.path
        } else if (event.type === 'complete') {
          if (event.summary) messages.value[messages.value.length - 1]!.text = event.summary
        } else if (event.type === 'error') throw new Error(event.message)
      })
    } else {
      await new Promise((resolve) => window.setTimeout(resolve, 650))
      const answer = `I can help refine that. I’ll update the project files to ${prompt.charAt(0).toLowerCase()}${prompt.slice(1).replace(/[.!?]$/, '')}.`
      for (const word of answer.split(' ')) {
        assistant.value += `${assistant.value ? ' ' : ''}${word}`
        messages.value[messages.value.length - 1]!.text = assistant.value
        await new Promise((resolve) => window.setTimeout(resolve, 18))
      }
      toastMessage('Demo preview updated · live AI generation is disabled in this deployment')
    }
    previewNonce.value++
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Generation failed. Partial output was preserved.'
    messages.value[messages.value.length - 1]!.text = `Generation couldn’t finish: ${message}`
    if (/credit|billing|api[_\s-]?key|anthropic|authentication|unauthorized/i.test(message)) {
      aiBillingNotice.value = 'Live AI needs an Anthropic API key with available credits. Your local demo still works.'
    }
    toastMessage(message)
  } finally {
    isGenerating.value = false
  }
}

async function saveFile() {
  if (!projectId.value || !isSignedIn) {
    toastMessage('Changes saved in this session')
    return
  }
  try {
    await saveProjectFile(projectId.value, activeFile.value.path, activeFile.value.content)
    toastMessage('File saved')
  } catch { toastMessage('Could not sync file. Your local edit is preserved.') }
}

async function openHistory() {
  showHistory.value = true
  if (!projectId.value) return
  try { snapshotItems.value = await listSnapshots(projectId.value) }
  catch { toastMessage('Could not load snapshots. Configure Firebase to sync history.') }
}

async function restoreVersion(snapshot: ProjectSnapshot) {
  if (!projectId.value) {
    files.value = Object.entries(snapshot.files).map(([path, file]) => ({ path, content: file.content, language: file.language }))
  } else {
    try {
      const restored = await restoreProjectSnapshot(projectId.value, snapshot.id)
      files.value = Object.entries(restored).map(([path, file]) => ({ path, content: file.content, language: file.language }))
    } catch (error) {
      toastMessage(error instanceof Error ? error.message : 'Could not restore this version')
      return
    }
  }
  selectedPath.value = files.value[0]?.path ?? ''
  previewNonce.value++
  showHistory.value = false
  toastMessage('Snapshot restored')
}

const previewDocument = computed(() => {
  const generatedPreview = files.value.find((file) => file.path === 'preview.html')?.content.trim()
  const previewCsp = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; font-src data:; connect-src 'none'; form-action 'none'; base-uri 'none'">`
  if (generatedPreview) {
    const withoutGeneratedPolicy = generatedPreview.replace(/<meta[^>]+http-equiv=["']Content-Security-Policy["'][^>]*>/gi, '')
    if (/<head[^>]*>/i.test(withoutGeneratedPolicy)) {
      return withoutGeneratedPolicy.replace(/<head([^>]*)>/i, `<head$1>${previewCsp}`)
    }
    return `<!doctype html><html><head>${previewCsp}</head><body>${withoutGeneratedPolicy}</body></html>`
  }
  const appFile = files.value.find((file) => file.path === 'src/App.vue')?.content ?? ''
  const title = appFile.match(/<strong>(.*?)<\/strong>/)?.[1] ?? 'Your HighLevel workspace'
  const dashboardContent = appFile.split('<main class="dashboard">')[1]?.split('</main>')[0]
  return `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; font-src data:; connect-src 'none'; form-action 'none'; base-uri 'none'"><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0;background:#fbfbfc;font:13px Inter,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;color:#24252b} .bar{height:42px;background:white;border-bottom:1px solid #eee;display:flex;align-items:center;justify-content:space-between;padding:0 16px;color:#777;font-size:11px}.brand{color:#5f5ce2;font-weight:700}.pill{color:#269672;background:#eaf7f1;border-radius:20px;padding:5px 8px;font-size:9px} ${files.value.find((f)=>f.path==='src/styles.css')?.content ?? ''} </style></head><body><div class="bar"><span class="brand">✳  HighLevel</span><span>${isConnected.value ? 'Connected workspace · ' + (locationName.value || 'Live data') : 'Preview mode · sample CRM data'}</span><span class="pill" id="live-badge">● ${isConnected.value ? 'Live' : 'Demo'}</span></div>${dashboardContent ?? '<div style="padding:48px;text-align:center"><h2>'+title+'</h2><p>Your generated app preview will appear here.</p></div>'}<script>
const safe=(value)=>{const span=document.createElement('span');span.textContent=value||'';return span.innerHTML};
function renderLiveData(contacts,appointments){try{
 if(contacts.length){document.querySelector('tbody').innerHTML=contacts.slice(0,5).map((contact)=>{const name=[contact.firstName,contact.lastName].filter(Boolean).join(' ')||contact.name||'Contact';const email=contact.email||'No email provided';const initials=name.split(/\\s+/).map((part)=>part[0]).join('').slice(0,2).toUpperCase();const status=contact.tags?.[0]||'Contact';return '<tr><td><div class="person"><span class="avatar">'+safe(initials)+'</span><span><b>'+safe(name)+'</b><small>'+safe(email)+'</small></span></div></td><td>'+safe(contact.companyName||contact.company||'—')+'</td><td><span class="status-pill lead">'+safe(status)+'</span></td><td>HighLevel</td><td>···</td></tr>'}).join('');document.querySelector('#preview-status').textContent='Connected to HighLevel · Live CRM data'}
if(appointments?.length){document.querySelector('.appointment-list').innerHTML=appointments.slice(0,4).map((item)=>{const time=item.startTime?new Date(Number(item.startTime)||item.startTime).toLocaleTimeString([],{hour:'numeric',minute:'2-digit'}):'Upcoming';return '<div class="appointment"><div class="appointment-time"><b>'+safe(time)+'</b><small>HL</small></div><span class="appointment-line"></span><div class="appointment-person"><span class="mini-avatar purple">HL</span><div><b>'+safe(item.title)+'</b><small>'+safe(item.contactName)+' · '+safe(item.startTime||'Scheduled')+'</small></div></div><span class="confirmed">'+safe(item.status)+'</span></div>'}).join('')}
document.querySelector('#live-badge').textContent='● Live';document.querySelector('#live-badge').style.color='#269672';
}catch(error){console.warn('HighLevel preview render failed',error)}}
window.addEventListener('message',(event)=>{if(event.data?.type==='genesis-data')renderLiveData(event.data.contacts||[],event.data.appointments||[])});
const action=(name)=>window.parent.postMessage({type:'genesis-action',action:name},'*');
document.querySelector('.primary-button')?.addEventListener('click',()=>action('add-contact'));
document.querySelector('.contact-actions .subtle-button')?.addEventListener('click',()=>action('view-contacts'));
document.querySelector('.appointment-title .subtle-button')?.addEventListener('click',()=>action('view-calendar'));
document.querySelector('.preview-note button')?.addEventListener('click',()=>action('refresh-preview'));
document.querySelectorAll('.table-footer button').forEach(b=>b.addEventListener('click',()=>action('pagination')));
document.querySelector('.search-input input')?.addEventListener('input',(event)=>{const term=event.target.value.toLowerCase();document.querySelectorAll('tbody tr').forEach(row=>row.hidden=!row.textContent.toLowerCase().includes(term))});
document.querySelector('tbody')?.addEventListener('click',(event)=>{if(event.target.closest('td:last-child'))action('contact-details')});
<\/script></body></html>`
})

const userInitial = computed(() => (userEmail.value || 'Alex').slice(0, 1).toUpperCase())
</script>

<template>
  <div v-if="auth && !authReady" class="auth-startup">
    <div class="brand-mark"><Sparkles :size="18" /></div>
    <strong>Loading your Genesis workspace…</strong>
  </div>
  <main v-else-if="showAuthGate" class="auth-landing">
    <section class="auth-story">
      <div class="auth-brand"><div class="brand-mark"><Sparkles :size="17" /></div><span>genesis</span></div>
      <Badge variant="outline" class="auth-kicker"><Sparkles :size="12" /> AI app builder for HighLevel</Badge>
      <h1>Build a workspace<br>that works for you.</h1>
      <p>Describe the CRM tools you need. Genesis helps you shape them, edit the code, and preview your project.</p>
      <div class="auth-benefits"><span><Check :size="14" /> Your projects, saved securely</span><span><Check :size="14" /> Connect a HighLevel sandbox</span><span><Check :size="14" /> Try the demo without an account</span></div>
      <div class="auth-story-foot"><span class="online-dot"></span> A calmer way to build custom CRM tools</div>
    </section>
    <section class="auth-card">
      <div class="auth-card-heading"><span>{{ authMode === 'signup' ? 'GET STARTED' : 'WELCOME BACK' }}</span><h2>{{ authMode === 'signup' ? 'Create your account' : 'Sign in to Genesis' }}</h2><p>{{ authMode === 'signup' ? 'Start building and save your projects.' : 'Pick up where you left off.' }}</p></div>
      <div class="auth-mode-switch"><button :class="{ active: authMode === 'signup' }" @click="authMode = 'signup'; authError = ''">Create account</button><button :class="{ active: authMode === 'signin' }" @click="authMode = 'signin'; authError = ''">Sign in</button></div>
      <form class="auth-page-form" @submit.prevent="submitAuth">
        <label class="auth-label">Email address<Input v-model="authEmail" type="email" required autocomplete="email" placeholder="you@company.com" class="auth-control" /></label>
        <label class="auth-label">Password<div class="password-input-wrap"><Input v-model="authPassword" :type="showPassword ? 'text' : 'password'" required minlength="6" :autocomplete="authMode === 'signup' ? 'new-password' : 'current-password'" placeholder="At least 6 characters" class="auth-control" /><button type="button" class="password-toggle" :aria-label="showPassword ? 'Hide password' : 'Show password'" @click="showPassword = !showPassword"><EyeOff v-if="showPassword" :size="15" /><Eye v-else :size="15" /></button></div></label>
        <p v-if="authError" class="auth-error">{{ authError }}</p>
        <Button class="modal-connect" type="submit" :disabled="authBusy"><LoaderCircle v-if="authBusy" :size="14" class="spin" />{{ authBusy ? 'Please wait…' : authMode === 'signup' ? 'Create account' : 'Sign in' }}</Button>
      </form>
      <div class="auth-separator"><span>OR</span></div>
      <button class="demo-entry" @click="continueAsDemo = true"><Play :size="13" /> Explore the demo without signing in</button>
      <small class="auth-privacy"><LockKeyhole :size="11" /> Your projects are private to your account.</small>
    </section>
  </main>
  <div v-else class="app-shell" :class="{ 'sidebar-collapsed': sidebarCollapsed }">
    <aside class="sidebar">
      <div class="brand-row"><div class="brand-mark"><Sparkles :size="16" /></div><span>genesis</span><button class="icon-button collapse" aria-label="Collapse sidebar" @click="sidebarCollapsed = !sidebarCollapsed"><PanelLeftClose :size="16" /></button></div>
      <button class="workspace-switch" @click="workspaceMenuOpen = !workspaceMenuOpen"><div class="workspace-avatar">A</div><div class="workspace-label"><strong>Acme Studio</strong><small>Free workspace</small></div><ChevronDown :size="14" /></button>
      <div v-if="workspaceMenuOpen" class="workspace-menu"><strong>Acme Studio</strong><small>Personal workspace</small><button @click="workspaceMenuOpen = false; toastMessage('Workspace settings are coming soon')">Workspace settings</button></div>
      <nav class="primary-nav">
        <button class="nav-item" :class="{ active: activeSection === 'overview' }" @click="navTo('overview')"><LayoutDashboard :size="16" /> Overview</button>
        <button class="nav-item" :class="{ active: activeSection === 'builder' }" @click="navTo('builder')"><WandSparkles :size="16" /> App builder <span class="nav-dot"></span></button>
        <button class="nav-item" :class="{ active: activeSection === 'integrations' }" @click="navTo('integrations')"><Globe2 :size="16" /> Integrations <span class="nav-count">2</span></button>
      </nav>
      <div class="sidebar-section"><div class="section-heading"><span>YOUR PROJECTS</span><button class="icon-button tiny" @click="newProject" aria-label="New project"><Plus :size="14" /></button></div>
        <button v-for="(project, index) in projectList" :key="project" class="project-link" :class="{ selected: project === projectName }" @click="chooseProject(project)"><span class="project-glyph" :class="'glyph-' + (index % 3)"><LayoutDashboard :size="13" /></span><span>{{ project }}</span><MoreHorizontal v-if="project === projectName" :size="14" class="project-more" @click.stop="removeCurrentProject" /></button>
      </div>
      <div class="sidebar-bottom">
        <div class="usage-card"><div class="usage-head"><span>AI generation</span><b>{{ isAiGenerationEnabled && functionsUrl ? 'API' : 'Demo' }}</b></div><small>{{ isAiGenerationEnabled && functionsUrl ? 'Live AI is enabled.' : 'Simulated responses; no AI API charges.' }}</small><a v-if="isAiGenerationEnabled" href="https://platform.claude.com/settings/billing" target="_blank" rel="noopener noreferrer">Manage API credits <ArrowUpRight :size="11" /></a></div>
        <button class="nav-item" @click="toastMessage('Help center will be available in the full release')"><CircleHelp :size="16" /> Help & support</button>
        <div v-if="profileMenuOpen" class="profile-menu"><small>{{ userEmail }}</small><button @click="logout"><LockKeyhole :size="13" /> Sign out</button></div>
        <button class="profile-row" @click="handleProfileClick"><div class="profile-avatar">{{ userInitial }}</div><span><strong>{{ userEmail ? userEmail.split('@')[0] : 'Alex Morgan' }}</strong><small>{{ userEmail || 'Alex Morgan · Demo user' }}</small></span><MoreHorizontal :size="16" /></button>
      </div>
    </aside>

    <main class="main-area">
      <header class="topbar">
        <div class="breadcrumbs"><button class="back-button" aria-label="Show projects" @click="projectMenuOpen = !projectMenuOpen"><ArrowLeft :size="15" /></button><span class="crumb-muted">Projects</span><ChevronRight :size="13" /><button class="project-selector" @click="projectMenuOpen = !projectMenuOpen">{{ projectName }} <ChevronDown :size="14" /></button><Badge variant="outline" class="saved-badge"><span class="saved-dot"></span> Saved</Badge>
          <div v-if="projectMenuOpen" class="project-menu"><button v-for="project in projectList" :key="project" @click="chooseProject(project); projectMenuOpen = false">{{ project }} <Check v-if="projectName === project" :size="13" /></button><hr><button @click="newProject(); projectMenuOpen = false"><Plus :size="13" /> New project</button></div>
        </div>
        <div class="top-actions"><button v-if="!isSignedIn" class="top-action signin-action" @click="showAuthModal = true"><LockKeyhole :size="14" /> <span>Sign in</span></button><button class="top-action" @click="openHistory"><History :size="15" /> <span>History</span></button><span class="top-divider"></span><button v-if="isConnected" class="connected-chip" @click="showConnectModal = true"><span class="connected-dot"></span>{{ locationName || 'HighLevel connected' }} <ChevronDown :size="12" /></button><button v-else class="connect-button" @click="showConnectModal = true"><Link2 :size="14" /> Connect HighLevel</button><button class="icon-button notification" aria-label="Notifications" @click="toastMessage('You’re all caught up')"><Bell :size="16" /><i></i></button><button class="share-button" @click="toastMessage('Share link copied to clipboard')"><ExternalLink :size="14" /> Share</button></div>
      </header>

      <section class="workspace">
        <aside class="chat-panel">
          <div class="panel-title"><div class="assistant-avatar"><Sparkles :size="15" /></div><div><strong>AI Assistant</strong><small><span class="online-dot"></span> Ready to build</small></div><button class="icon-button panel-more" aria-label="More options" @click="toastMessage('Ask Genesis to modify the current project')"><MoreHorizontal :size="17" /></button></div>
          <div class="chat-context"><div class="context-icon"><Activity :size="14" /></div><div><strong>HighLevel app builder</strong><small>Connected to Contacts, Conversations & Calendars</small></div></div>
          <div class="messages">
            <div class="day-divider"><span>Today, June 16</span></div>
            <div v-for="(message, index) in messages" :key="index" class="message" :class="message.role">
              <div v-if="message.role === 'assistant'" class="message-avatar"><Sparkles :size="12" /></div>
              <div class="message-body"><div v-if="message.role === 'user'" class="message-author">You <span>{{ message.time }}</span></div><div class="message-bubble"><span v-if="!message.text && isGenerating" class="typing"><i></i><i></i><i></i></span>{{ message.text }}<span v-if="!message.text && isGenerating" class="stream-cursor"></span></div><div v-if="message.role === 'assistant' && message.text" class="message-meta"><span><Check :size="11" /> Generated</span><button @click="copyText(message.text)"><Copy :size="11" /> Copy</button></div></div>
            </div>
            <div v-if="messages.length === 1" class="suggestions"><div class="suggestion-label"><Sparkles :size="12" /> TRY ASKING</div><button @click="input='Add a filter for contact status and a CSV export button'; sendPrompt()">Add contact filters and CSV export <ArrowUpRight :size="13" /></button><button @click="input='Show this week’s appointment activity in a small chart'; sendPrompt()">Add an appointments chart <ArrowUpRight :size="13" /></button></div>
          </div>
          <div class="prompt-area">
            <div v-if="aiBillingNotice" class="ai-billing-notice"><div><strong>Live AI isn’t available</strong><p>{{ aiBillingNotice }}</p><a href="https://platform.claude.com/settings/billing" target="_blank" rel="noopener noreferrer">Buy or manage API credits <ArrowUpRight :size="12" /></a></div><button class="icon-button tiny" aria-label="Dismiss" @click="aiBillingNotice = ''"><X :size="14" /></button></div>
            <div class="prompt-box"><Textarea v-model="input" rows="3" placeholder="Describe what you want to build..." @keydown.enter.exact.prevent="sendPrompt" /><div class="prompt-tools"><div class="prompt-tool-left"><button class="icon-button tiny" title="Add context" @click="toastMessage('Project files are already included as context')"><Plus :size="15" /></button><span class="prompt-hint"><Command :size="11" /> Enter to send</span></div><Button size="icon" class="send-button" :disabled="!input.trim() || isGenerating" @click="sendPrompt"><LoaderCircle v-if="isGenerating" :size="15" class="spin" /><Send v-else :size="15" /></Button></div></div>
            <div class="prompt-foot"><LockKeyhole :size="11" /> Your project context is private</div>
          </div>
        </aside>

        <section class="editor-panel">
          <div class="editor-toolbar"><div class="tab-list"><button v-for="file in files" :key="file.path" class="file-tab" :class="{ active: selectedPath === file.path }" @click="selectedPath = file.path"><component :is="fileIcon(file.path)" :size="13" />{{ file.path.split('/').pop() }}<span v-if="selectedPath === file.path" class="tab-close">×</span></button></div><div class="editor-controls"><button class="icon-button tiny" title="Save file" @click="saveFile"><Check :size="14" /></button><button class="icon-button tiny" title="Editor options" @click="toastMessage('Editor is ready for direct edits')"><MoreHorizontal :size="16" /></button></div></div>
          <div class="code-toolbar"><div class="file-breadcrumb"><span>src</span><ChevronRight :size="12" /><b>{{ activeFile.path.split('/').pop() }}</b><span class="language-chip">{{ activeFile.language }}</span></div><div class="code-actions"><span v-if="isGenerating" class="generating-indicator"><span class="pulse-dot"></span> Generating</span><button class="icon-button tiny" title="Copy code" @click="copyText(activeFile.content)"><Copy :size="13" /></button><button class="icon-button tiny" title="Editor options" @click="toastMessage('Editor options: use the file explorer to switch files')"><MoreHorizontal :size="15" /></button></div></div>
          <div class="editor-body"><aside class="file-tree"><div class="file-tree-label">EXPLORER</div><button v-for="file in files" :key="file.path" :class="{ active: selectedPath === file.path }" @click="selectedPath = file.path"><component :is="fileIcon(file.path)" :size="13" />{{ file.path.split('/').pop() }}</button><button class="add-file" @click="toastMessage('Create files through the AI prompt')"><Plus :size="13" /> New file</button></aside><VueMonacoEditor v-model:value="editorValue" :language="activeFile.language === 'vue' ? 'html' : activeFile.language" theme="vs-dark" :options="liveEditorOptions" /></div>
          <footer class="editor-status"><span><span class="status-green"></span> TypeScript Vue</span><span>UTF-8</span><span>Ln 12, Col 1</span><button @click="saveFile"><Check :size="12" /> Save changes</button></footer>
        </section>

        <section class="preview-panel">
          <div class="preview-toolbar"><div class="preview-heading"><div class="preview-toggle"><button :class="{ 'preview-selected': previewMode === 'preview' }" @click="previewMode = 'preview'"><Play :size="12" /> Preview</button><button :class="{ 'preview-selected': previewMode === 'code' }" @click="previewMode = 'code'"><Code2 :size="13" /> Code</button></div><span class="preview-live"><i></i> Live</span></div><div class="preview-tools"><button class="icon-button tiny" title="Back" @click="toastMessage('No previous preview page')"><ChevronLeft :size="15" /></button><button class="icon-button tiny" title="Forward" @click="toastMessage('No next preview page')"><ChevronRight :size="15" /></button><div class="url-field"><LockKeyhole :size="11" /><span>localhost:3000/contacts</span><RefreshCw :size="12" /></div><button class="icon-button tiny" title="Open source file" @click="previewMode = 'code'"><ArrowUpRight :size="14" /></button><span class="preview-divider"></span><button class="device-button" :class="{ selected: isMobilePreview }" title="Toggle mobile width" @click="isMobilePreview = !isMobilePreview"><PanelRightClose :size="14" /></button><button class="icon-button tiny" title="Preview options" @click="toastMessage('Preview runs in a restricted sandbox')"><MoreHorizontal :size="16" /></button></div></div>
          <div class="preview-canvas" :class="{ 'mobile-preview': isMobilePreview }"><iframe v-if="previewMode === 'preview'" ref="previewFrame" :key="previewNonce" title="Generated HighLevel app preview" :srcdoc="previewDocument" sandbox="allow-scripts" @load="sendPreviewAuth(previewFrame)" /><pre v-else class="preview-source">{{ activeFile.content }}</pre></div>
          <div class="preview-footer"><span><span class="preview-dot"></span> {{ isConnected ? 'Live HighLevel data' : 'Sample data' }}</span><button @click="previewNonce++"><RefreshCw :size="12" /> Refresh preview</button></div>
        </section>
      </section>
      <footer class="global-status"><span><span class="status-green"></span> All systems operational</span><span>Genesis AI <b>v1.0.0</b></span><button @click="toastMessage('See README.md for setup and deployment docs')"><BookOpen :size="12" /> Docs</button><button @click="toastMessage('Local workspace is ready')"><Activity :size="12" /> Status</button><button class="global-shortcuts" @click="toastMessage('Keyboard shortcut: Enter sends a prompt')"><Command :size="11" /> K</button></footer>
    </main>

    <div v-if="showContactModal" class="modal-backdrop" @click.self="showContactModal = false"><form class="connect-modal auth-modal" @submit.prevent="submitContact"><button type="button" class="modal-close" @click="showContactModal = false"><X :size="17" /></button><div class="modal-icon"><Plus :size="20" /></div><h2>Add a contact</h2><p>{{ isConnected ? 'Create this contact in your connected HighLevel location.' : 'Add a contact to the local demo preview.' }}</p><label class="auth-label">First name<Input v-model="contactDraft.firstName" required placeholder="Jamie" class="auth-control" /></label><label class="auth-label">Last name<Input v-model="contactDraft.lastName" placeholder="Taylor" class="auth-control" /></label><label class="auth-label">Email<Input v-model="contactDraft.email" type="email" required placeholder="jamie@example.com" class="auth-control" /></label><label class="auth-label">Company<Input v-model="contactDraft.companyName" placeholder="Acme Inc." class="auth-control" /></label><Button class="modal-connect" type="submit" :disabled="isSavingContact"><LoaderCircle v-if="isSavingContact" :size="14" class="spin" />{{ isSavingContact ? 'Adding contact…' : 'Add contact' }}</Button><button type="button" class="modal-cancel" @click="showContactModal = false">Cancel</button></form></div>
    <div v-if="showConnectModal" class="modal-backdrop" @click.self="showConnectModal = false"><div class="connect-modal"><button class="modal-close" @click="showConnectModal = false"><X :size="17" /></button><div class="modal-icon"><Link2 :size="20" /></div><h2>Connect your HighLevel account</h2><p v-if="functionsUrl">Securely connect a location to give your generated apps access to real CRM data.</p><p v-else>This demo link doesn’t have a deployed OAuth backend. HighLevel data is shown as sample data here.</p><div class="permission-list"><div><Check :size="14" /> Contacts, conversations & appointments</div><div><Check :size="14" /> OAuth tokens stay encrypted on the server</div><div><Check :size="14" /> Revoke access any time</div></div><Button class="modal-connect" :disabled="!functionsUrl" @click="connectHighLevel"><Link2 :size="15" /> {{ functionsUrl ? 'Continue to HighLevel' : 'OAuth unavailable in demo' }}</Button><button class="modal-cancel" @click="showConnectModal = false">Close</button><small v-if="functionsUrl">You'll be redirected to HighLevel to authorize this connection.</small></div></div>
    <div v-if="showAuthModal" class="modal-backdrop" @click.self="showAuthModal = false"><form class="connect-modal auth-modal" @submit.prevent="submitAuth"><button type="button" class="modal-close" @click="showAuthModal = false"><X :size="17" /></button><div class="modal-icon"><LockKeyhole :size="20" /></div><h2>{{ authMode === 'signin' ? 'Welcome back' : 'Create your account' }}</h2><p>{{ authMode === 'signin' ? 'Sign in to save projects and generate apps with AI.' : 'Create an account to start building HighLevel apps.' }}</p><label class="auth-label">Email address<Input v-model="authEmail" type="email" required autocomplete="email" placeholder="you@company.com" class="auth-control" /></label><label class="auth-label">Password<div class="password-input-wrap"><Input v-model="authPassword" :type="showPassword ? 'text' : 'password'" required minlength="6" autocomplete="current-password" placeholder="At least 6 characters" class="auth-control" /><button type="button" class="password-toggle" :aria-label="showPassword ? 'Hide password' : 'Show password'" @click="showPassword = !showPassword"><EyeOff v-if="showPassword" :size="15" /><Eye v-else :size="15" /></button></div></label><p v-if="authError" class="auth-error">{{ authError }}</p><Button class="modal-connect" type="submit" :disabled="authBusy"><LoaderCircle v-if="authBusy" :size="14" class="spin" />{{ authMode === 'signin' ? 'Sign in' : 'Create account' }}</Button><button type="button" class="modal-cancel" @click="authMode = authMode === 'signin' ? 'signup' : 'signin'">{{ authMode === 'signin' ? 'New here? Create an account' : 'Already have an account? Sign in' }}</button></form></div>
    <div v-if="showHistory" class="drawer-backdrop" @click.self="showHistory = false"><aside class="history-drawer"><div class="drawer-head"><div><h2>Version history</h2><p>Restore a previous snapshot of this project.</p></div><button class="icon-button" @click="showHistory = false"><X :size="17" /></button></div><div class="history-entry current"><div class="history-line"><span class="history-node"></span><i></i></div><div class="history-content"><div class="history-top"><b>Current version</b><span>Now</span></div><p>Latest workspace changes</p><Badge variant="secondary">Current</Badge></div></div><div v-for="(snapshot, index) in snapshotItems" :key="snapshot.id" class="history-entry"><div class="history-line"><span class="history-node"></span><i v-if="index < snapshotItems.length - 1"></i></div><div class="history-content"><div class="history-top"><b>{{ snapshot.summary }}</b><span>{{ snapshot.createdAt ? new Date(snapshot.createdAt).toLocaleString() : 'Recently' }}</span></div><p>{{ Object.keys(snapshot.files).length }} files · Saved snapshot</p><button class="restore-button" @click="restoreVersion(snapshot)"><History :size="12" /> Restore this version</button></div></div><div v-if="!snapshotItems.length" class="empty-history"><History :size="18" /><p>No saved snapshots yet.</p><small>Each AI generation will save a restorable version.</small></div></aside></div>
    <transition name="toast"><div v-if="toast" class="toast-message"><Check :size="15" />{{ toast }}</div></transition>
  </div>
</template>
