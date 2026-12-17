import Anthropic from "@anthropic-ai/sdk";
import { initializeApp } from "firebase-admin/app";
import { FieldValue, getFirestore } from "firebase-admin/firestore";
import { getAuth } from "firebase-admin/auth";
import { defineSecret } from "firebase-functions/params";
import { onRequest } from "firebase-functions/v2/https";
import { randomBytes } from "node:crypto";

initializeApp();
const db = getFirestore();
const region = "us-central1";
const anthropicKey = defineSecret("ANTHROPIC_API_KEY");
const highLevelClientId = defineSecret("HL_CLIENT_ID");
const highLevelClientSecret = defineSecret("HL_CLIENT_SECRET");
const highLevelRedirectUri = defineSecret("HL_REDIRECT_URI");
const frontendUrl = process.env.FRONTEND_URL ?? "http://localhost:5173";
const highLevelBase = "https://services.leadconnectorhq.com";
const apiVersion = "2021-07-28";
const allowedOrigins = new Set([frontendUrl, "http://localhost:5173", "http://127.0.0.1:5173"]);

type AuthenticatedRequest = { uid: string; body: Record<string, unknown> };
type FileMap = Record<string, { content: string; language: string }>;
type Snapshot = { files: FileMap; createdAt: FirebaseFirestore.Timestamp; summary?: string };

function cors(req: Parameters<Parameters<typeof onRequest>[0]>[0], res: Parameters<Parameters<typeof onRequest>[0]>[1]) {
  const origin = req.headers.origin;
  if (origin && allowedOrigins.has(origin)) {
    res.set("Access-Control-Allow-Origin", origin);
    res.set("Vary", "Origin");
  }
  res.set("Access-Control-Allow-Methods", "GET, POST, PUT, OPTIONS");
  res.set("Access-Control-Allow-Headers", "Authorization, Content-Type, Accept");
  res.set("Access-Control-Max-Age", "3600");
  if (req.method === "OPTIONS") {
    res.status(204).end();
    return true;
  }
  return false;
}

async function authenticated(req: Parameters<Parameters<typeof onRequest>[0]>[0]): Promise<AuthenticatedRequest> {
  const header = req.headers.authorization ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!token) throw new HttpError(401, "Sign in to continue.");
  const decoded = await getAuth().verifyIdToken(token);
  return { uid: decoded.uid, body: (req.body ?? {}) as Record<string, unknown> };
}

class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

function sendError(res: Parameters<Parameters<typeof onRequest>[0]>[1], error: unknown) {
  const status = error instanceof HttpError ? error.status : 500;
  const message = error instanceof Error ? error.message : "Unexpected server error.";
  if (!res.headersSent) res.status(status).json({ error: message });
  else if (!res.writableEnded && !res.destroyed) {
    res.write(`data: ${JSON.stringify({ type: "error", message })}\n\n`);
    res.end();
  }
}

function validProjectId(value: unknown): value is string {
  return typeof value === "string" && /^[A-Za-z0-9_-]{1,128}$/.test(value);
}

function validFilePath(value: unknown): value is string {
  return typeof value === "string"
    && value.length <= 180
    && !value.startsWith("/")
    && !value.includes("..")
    && /^[A-Za-z0-9_./-]+$/.test(value);
}

async function getOwnedProject(uid: string, projectId: unknown) {
  if (!validProjectId(projectId)) throw new HttpError(400, "A valid project ID is required.");
  const ref = db.collection("projects").doc(projectId);
  const snapshot = await ref.get();
  if (!snapshot.exists || snapshot.get("ownerId") !== uid || snapshot.get("deletedAt")) {
    throw new HttpError(404, "Project not found.");
  }
  return { ref, data: snapshot.data() as { files?: FileMap; name?: string; locationId?: string | null } };
}

async function getHighLevelToken(uid: string) {
  const ref = db.collection("users").doc(uid).collection("integrations").doc("highlevel");
  const snapshot = await ref.get();
  if (!snapshot.exists) throw new HttpError(409, "Connect a HighLevel location first.");
  const integration = snapshot.data() as {
    accessToken: string;
    refreshToken: string;
    expiresAt: FirebaseFirestore.Timestamp;
    locationId: string;
    locationName?: string;
  };
  if (integration.expiresAt.toMillis() > Date.now() + 60_000) return { ...integration, ref };
  const result = await fetch(`${highLevelBase}/oauth/token`, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      Version: "v3",
      Accept: "application/json",
    },
    body: new URLSearchParams({
      client_id: highLevelClientId.value(),
      client_secret: highLevelClientSecret.value(),
      grant_type: "refresh_token",
      refresh_token: integration.refreshToken,
      user_type: "Location",
    }),
  });
  if (!result.ok) {
    await ref.delete();
    throw new HttpError(401, "Your HighLevel connection expired. Please connect it again.");
  }
  const tokens = await result.json() as { access_token: string; refresh_token: string; expires_in: number; locationId?: string };
  const updated = {
    ...integration,
    accessToken: tokens.access_token,
    refreshToken: tokens.refresh_token,
    expiresAt: new Date(Date.now() + tokens.expires_in * 1000),
    locationId: tokens.locationId ?? integration.locationId,
    updatedAt: FieldValue.serverTimestamp(),
  };
  await ref.set(updated, { merge: true });
  return { ...updated, ref };
}

async function highLevelFetch(
  uid: string,
  endpoint: string,
  options: { method?: "GET" | "POST" | "PUT"; body?: unknown; version?: string } = {},
) {
  const auth = await getHighLevelToken(uid);
  const response = await fetch(`${highLevelBase}${endpoint}`, {
    method: options.method ?? "GET",
    headers: {
      Authorization: `Bearer ${auth.accessToken}`,
      Version: options.version ?? apiVersion,
      Accept: "application/json",
      ...(options.body ? { "Content-Type": "application/json" } : {}),
    },
    ...(options.body ? { body: JSON.stringify(options.body) } : {}),
  });
  if (!response.ok) {
    const body = await response.text();
    throw new HttpError(response.status, `HighLevel API request failed (${response.status}): ${body.slice(0, 240)}`);
  }
  return { data: await response.json(), locationId: auth.locationId, locationName: auth.locationName };
}

export const highLevelOAuthStart = onRequest({ region, secrets: [highLevelClientId, highLevelRedirectUri] }, async (req, res) => {
  if (cors(req, res)) return;
  try {
    const { uid } = await authenticated(req);
    const appVersionId = process.env.HL_APP_VERSION_ID;
    if (!appVersionId) throw new HttpError(500, "Set HL_APP_VERSION_ID to the Marketplace draft version ID.");
    const state = randomBytes(24).toString("hex");
    await db.collection("oauthStates").doc(state).set({
      uid,
      createdAt: FieldValue.serverTimestamp(),
      expiresAt: new Date(Date.now() + 10 * 60_000),
    });
    const params = new URLSearchParams({
      response_type: "code",
      client_id: highLevelClientId.value(),
      redirect_uri: highLevelRedirectUri.value(),
      scope: "contacts.readonly contacts.write conversations.readonly conversations/message.readonly conversations/message.write calendars.readonly calendars/events.readonly locations.readonly",
      state,
      version_id: appVersionId,
    });
    res.json({ url: `https://marketplace.gohighlevel.com/v2/oauth/chooselocation?${params.toString()}` });
  } catch (error) {
    sendError(res, error);
  }
});

export const oauthCallback = onRequest({
  region,
  secrets: [highLevelClientId, highLevelClientSecret, highLevelRedirectUri],
}, async (req, res) => {
  try {
    const code = typeof req.query.code === "string" ? req.query.code : "";
    const state = typeof req.query.state === "string" ? req.query.state : "";
    if (!code || !state) throw new HttpError(400, "The HighLevel authorization response is incomplete.");
    const stateRef = db.collection("oauthStates").doc(state);
    const stateSnapshot = await stateRef.get();
    if (!stateSnapshot.exists || stateSnapshot.get("expiresAt").toMillis() < Date.now()) {
      throw new HttpError(400, "This connection link expired. Please try again.");
    }
    const uid = stateSnapshot.get("uid") as string;
    await stateRef.delete();
    const response = await fetch(`${highLevelBase}/oauth/token`, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Version: "v3",
        Accept: "application/json",
      },
      body: new URLSearchParams({
        client_id: highLevelClientId.value(),
        client_secret: highLevelClientSecret.value(),
        grant_type: "authorization_code",
        code,
        redirect_uri: highLevelRedirectUri.value(),
        user_type: "Location",
      }),
    });
    const tokens = await response.json() as {
      access_token?: string; refresh_token?: string; expires_in?: number;
      locationId?: string; location_id?: string; companyId?: string;
    };
    if (!response.ok || !tokens.access_token || !tokens.refresh_token) {
      throw new HttpError(502, "HighLevel token exchange failed. Check the OAuth app configuration.");
    }
    const locationId = tokens.locationId ?? tokens.location_id;
    if (!locationId) throw new HttpError(502, "HighLevel did not return a location ID.");
    let locationName: string | undefined;
    try {
      const location = await fetch(`${highLevelBase}/locations/${encodeURIComponent(locationId)}`, {
        headers: { Authorization: `Bearer ${tokens.access_token}`, Version: apiVersion },
      });
      const locationData = await location.json() as { location?: { name?: string }; name?: string };
      locationName = locationData.location?.name ?? locationData.name;
    } catch { /* Location name is optional; OAuth is still established. */ }
    await db.collection("users").doc(uid).collection("integrations").doc("highlevel").set({
      accessToken: tokens.access_token,
      refreshToken: tokens.refresh_token,
      expiresAt: new Date(Date.now() + (tokens.expires_in ?? 86400) * 1000),
      locationId,
      locationName: locationName ?? "Connected location",
      companyId: tokens.companyId ?? null,
      updatedAt: FieldValue.serverTimestamp(),
    });
    res.redirect(302, `${frontendUrl}/?highlevel=connected`);
  } catch (error) {
    const message = error instanceof Error ? error.message : "HighLevel connection failed.";
    res.redirect(302, `${frontendUrl}/?highlevel_error=${encodeURIComponent(message)}`);
  }
});

export const highLevelStatus = onRequest({
  region,
  secrets: [highLevelClientId, highLevelClientSecret],
}, async (req, res) => {
  if (cors(req, res)) return;
  try {
    const { uid } = await authenticated(req);
    const token = await getHighLevelToken(uid);
    res.json({ connected: true, locationId: token.locationId, locationName: token.locationName ?? "Connected location" });
  } catch (error) {
    if (error instanceof HttpError && error.status === 409) res.json({ connected: false });
    else sendError(res, error);
  }
});

export const highLevelProxy = onRequest({
  region,
  secrets: [highLevelClientId, highLevelClientSecret],
}, async (req, res) => {
  if (cors(req, res)) return;
  try {
    const { uid } = await authenticated(req);
    const pathResource = req.path.match(/^\/api\/highlevel\/(contacts|conversations|appointments|calendars|availability)(?:\/|$)/)?.[1] ?? "";
    const resource = typeof req.query.resource === "string" ? req.query.resource : pathResource;
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
    const search = typeof req.query.query === "string" ? req.query.query.slice(0, 100) : "";
    const { locationId } = await getHighLevelToken(uid);
    const query = new URLSearchParams({ locationId, limit: String(limit) });
    let endpoint = "";
    let method: "GET" | "POST" | "PUT" = "GET";
    let version = "v3";
    let requestBody: Record<string, unknown> | undefined;
    if (resource === "contacts") {
      if (req.method === "POST") {
        const body = req.body as Record<string, unknown>;
        const action = body.action;
        if (action === "search") {
          const searchText = typeof body.query === "string" ? body.query.slice(0, 75) : "";
          endpoint = "/contacts/search";
          requestBody = {
            locationId,
            pageLimit: Math.min(500, Math.max(1, Number(body.limit) || limit)),
            page: 1,
            query: searchText,
          };
          method = "POST";
          version = "v3";
        } else {
        const allowedFields = ["firstName", "lastName", "email", "phone", "companyName", "tags", "customFields"];
        const contactData = Object.fromEntries(Object.entries((body.contact ?? {}) as Record<string, unknown>)
          .filter(([key]) => allowedFields.includes(key)));
        if (action === "create") {
          if (!Object.keys(contactData).length) throw new HttpError(400, "Provide contact fields to create.");
          endpoint = "/contacts/";
          requestBody = { ...contactData, locationId };
        } else if (action === "update") {
          if (typeof body.contactId !== "string" || !/^[A-Za-z0-9_-]{1,128}$/.test(body.contactId) || !Object.keys(contactData).length) {
            throw new HttpError(400, "Provide a valid contactId and contact fields to update.");
          }
          endpoint = `/contacts/${encodeURIComponent(body.contactId)}`;
          requestBody = contactData;
        } else {
          throw new HttpError(400, "For contact writes set action to create or update.");
        }
        method = action === "create" ? "POST" : "PUT";
        }
      } else if (req.method === "GET") {
        endpoint = "/contacts/search";
        method = "POST";
        requestBody = { locationId, pageLimit: limit, page: 1, query: search.slice(0, 75) };
      } else {
        throw new HttpError(405, "Unsupported contacts method.");
      }
    } else if (resource === "conversations") {
      if (req.method === "POST") {
        const body = req.body as Record<string, unknown>;
        if (body.action !== "send" || typeof body.message !== "string" || body.message.length < 1 || body.message.length > 4000) {
          throw new HttpError(400, "For conversation writes set action to send and provide a message.");
        }
        if (typeof body.contactId !== "string" && typeof body.conversationId !== "string") {
          throw new HttpError(400, "Provide a contactId or conversationId.");
        }
        endpoint = "/conversations/messages";
        requestBody = {
          type: typeof body.type === "string" ? body.type.slice(0, 20) : "SMS",
          ...(typeof body.contactId === "string" ? { contactId: body.contactId } : {}),
          ...(typeof body.conversationId === "string" ? { conversationId: body.conversationId } : {}),
          message: body.message,
        };
        method = "POST";
      } else if (req.method === "GET" && typeof req.query.conversationId === "string") {
        const messagesQuery = new URLSearchParams({ limit: String(limit) });
        if (typeof req.query.lastMessageId === "string") messagesQuery.set("lastMessageId", req.query.lastMessageId);
        if (typeof req.query.type === "string") messagesQuery.set("type", req.query.type.slice(0, 100));
        endpoint = `/conversations/${encodeURIComponent(req.query.conversationId)}/messages?${messagesQuery.toString()}`;
        version = "v3";
      } else if (req.method === "GET") {
        endpoint = `/conversations/search?${query.toString()}`;
      } else {
        throw new HttpError(405, "Unsupported conversations method.");
      }
    } else if (resource === "appointments") {
      if (req.method !== "GET") throw new HttpError(405, "Appointments are read-only through this proxy.");
      const calendarId = typeof req.query.calendarId === "string" ? req.query.calendarId : "";
      const groupId = typeof req.query.groupId === "string" ? req.query.groupId : "";
      const userId = typeof req.query.userId === "string" ? req.query.userId : "";
      if (!calendarId && !groupId && !userId) {
        throw new HttpError(400, "Provide calendarId, groupId, or userId to list appointments.");
      }
      const startTime = Number(req.query.startTime) || Date.now();
      const endTime = Number(req.query.endTime) || startTime + 30 * 24 * 60 * 60 * 1000;
      if (endTime <= startTime || endTime - startTime > 31 * 24 * 60 * 60 * 1000) {
        throw new HttpError(400, "Appointment date ranges must be positive and no longer than 31 days.");
      }
      const eventsQuery = new URLSearchParams({
        locationId,
        startTime: String(startTime),
        endTime: String(endTime),
        ...(calendarId ? { calendarId } : {}),
        ...(groupId ? { groupId } : {}),
        ...(userId ? { userId } : {}),
      });
      endpoint = `/calendars/events?${eventsQuery.toString()}`;
      version = "v3";
    } else if (resource === "calendars") {
      if (req.method !== "GET") throw new HttpError(405, "Calendars are read-only through this proxy.");
      const calendarsQuery = new URLSearchParams({ locationId });
      if (typeof req.query.groupId === "string") calendarsQuery.set("groupId", req.query.groupId);
      endpoint = `/calendars/?${calendarsQuery.toString()}`;
      version = "v3";
    } else if (resource === "availability") {
      if (req.method !== "GET") throw new HttpError(405, "Calendar availability is read-only through this proxy.");
      const calendarId = typeof req.query.calendarId === "string" ? req.query.calendarId : "";
      const startDate = Number(req.query.startDate);
      const endDate = Number(req.query.endDate);
      if (!/^[A-Za-z0-9_-]{1,128}$/.test(calendarId) || !Number.isFinite(startDate) || !Number.isFinite(endDate)) {
        throw new HttpError(400, "Provide a calendarId and epoch-millisecond startDate/endDate.");
      }
      if (endDate <= startDate || endDate - startDate > 31 * 24 * 60 * 60 * 1000) {
        throw new HttpError(400, "Availability date ranges must be positive and no longer than 31 days.");
      }
      const availabilityQuery = new URLSearchParams({ startDate: String(startDate), endDate: String(endDate) });
      for (const key of ["timezone", "userId", "duration"]) {
        const value = req.query[key];
        if (typeof value === "string" && value.length <= 100) availabilityQuery.set(key, value);
      }
      endpoint = `/calendars/${encodeURIComponent(calendarId)}/free-slots?${availabilityQuery.toString()}`;
      version = "v3";
    } else {
      throw new HttpError(400, "Unsupported HighLevel resource.");
    }
    const result = await highLevelFetch(uid, endpoint, { method, body: requestBody, version });
    res.json(result.data);
  } catch (error) {
    sendError(res, error);
  }
});

export const saveFile = onRequest({ region }, async (req, res) => {
  if (cors(req, res)) return;
  try {
    const { uid, body } = await authenticated(req);
    if (req.method !== "POST") throw new HttpError(405, "Use POST to save a file.");
    const { ref, data } = await getOwnedProject(uid, body.projectId);
    if (!validFilePath(body.path) || typeof body.content !== "string") throw new HttpError(400, "Invalid file path or content.");
    if (body.content.length > 250_000) throw new HttpError(413, "File is too large.");
    const files = data.files ?? {};
    files[body.path] = { content: body.content, language: body.path.split(".").pop() ?? "text" };
    await ref.update({ files, updatedAt: FieldValue.serverTimestamp() });
    res.json({ saved: true });
  } catch (error) {
    sendError(res, error);
  }
});

export const generate = onRequest({
  region,
  timeoutSeconds: 540,
  memory: "1GiB",
  secrets: [anthropicKey],
}, async (req, res) => {
  if (cors(req, res)) return;
  let streamStarted = false;
  let partialResponse = "";
  let projectRef: FirebaseFirestore.DocumentReference | null = null;
  try {
    if (req.method !== "POST") throw new HttpError(405, "Use POST to generate a project.");
    const { uid, body } = await authenticated(req);
    if (typeof body.prompt !== "string" || body.prompt.trim().length < 2 || body.prompt.length > 5000) {
      throw new HttpError(400, "Enter a prompt between 2 and 5,000 characters.");
    }
    const { ref, data } = await getOwnedProject(uid, body.projectId);
    projectRef = ref;
    const currentFiles = data.files ?? {};
    if (anthropicKey.value() === "DISABLED_FOR_DEMO") {
      throw new HttpError(503, "Live AI generation is disabled in this demo deployment.");
    }
    const integration = await db.collection("users").doc(uid).collection("integrations").doc("highlevel").get();
    const highLevelContext = integration.exists
      ? `HighLevel is connected for location ${integration.get("locationName") ?? "the user's location"} (${integration.get("locationId")}). Use the generated app's secure proxy routes /api/highlevel/contacts, /api/highlevel/conversations, /api/highlevel/appointments, and /api/highlevel/calendars; never expose access tokens in generated code.`
      : "HighLevel is not connected yet. Build the integration against the secure /api/highlevel/* proxy routes and include a graceful disconnected state.";
    const snapshot = await ref.collection("snapshots").add({
      files: currentFiles,
      createdAt: FieldValue.serverTimestamp(),
      summary: "Before generation",
      source: "generation",
    });
    res.status(200);
    res.set({
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    });
    res.flushHeaders();
    streamStarted = true;
    const emit = (event: Record<string, unknown>) => {
      if (!res.writableEnded && !res.destroyed) res.write(`data: ${JSON.stringify(event)}\n\n`);
    };
    const anthropic = new Anthropic({ apiKey: anthropicKey.value() });
    const prompt = `You are Genesis, a senior Vue 3 developer. Update this HighLevel marketplace app in response to the user's request.

Project: ${data.name ?? "HighLevel app"}
HighLevel integration: ${highLevelContext}
The authenticated HighLevel proxy contract is:
- GET /api/highlevel/contacts?query=...&limit=... (search/list)
- POST /api/highlevel/contacts with JSON { "action": "search", "query": "...", "limit": 20 }
- POST /api/highlevel/contacts with JSON { "action": "create", "contact": { "firstName", "lastName", "email", "phone", "companyName", "tags" } }
- POST /api/highlevel/contacts with JSON { "action": "update", "contactId": "...", "contact": { allowed contact fields } }
- GET /api/highlevel/conversations?limit=... and GET /api/highlevel/conversations?conversationId=...
- POST /api/highlevel/conversations with JSON { "action": "send", "contactId": "...", "message": "...", "type": "SMS" }
- GET /api/highlevel/calendars
- GET /api/highlevel/appointments?calendarId=...&startTime=...&endTime=... (epoch milliseconds)
- GET /api/highlevel/availability?calendarId=...&startDate=...&endDate=... (epoch milliseconds; at most 31 days)
All requests require the current Firebase ID token in the Authorization: Bearer header. Never put HighLevel access tokens in generated code. Validate user input and show API errors in the UI.
Always include a complete, standalone "preview.html" file that implements the same user-facing app as the Vue files. The iframe executes this file directly; use only inline HTML, CSS, and vanilla JavaScript with no external scripts, packages, fonts, or network requests. Preserve useful app interactions in the standalone preview.
The host sends a postMessage event with { "type": "genesis-data", "contacts": [...], "appointments": [...] } containing only safe display fields. Listen for this event in preview.html and render those real HighLevel records safely (prefer textContent or DOM creation; do not interpolate untrusted strings into HTML). Do not expect OAuth tokens inside the iframe.
Existing files (bounded context):
${JSON.stringify(Object.fromEntries(Object.entries(currentFiles).slice(0, 15).map(([path, file]) => [path, file.content.slice(0, 14000)])))}

User request:
${body.prompt}

Return ONLY valid JSON with shape {"summary":"short user-facing summary","files":[{"path":"relative/path","content":"complete file content"}]}. Include complete contents for every changed file, keep the result self-contained, avoid external dependencies, and do not use unsafe dynamic evaluation. Generate real Vue code that uses the secure HighLevel proxy when relevant.`;
    const messageStream = anthropic.messages.stream({
      model: "claude-sonnet-5-5",
      max_tokens: 8000,
      system: "You generate safe, concise, production-quality Vue 3 HighLevel applications. Output valid JSON only.",
      messages: [{ role: "user", content: prompt }],
    });
    messageStream.on("text", (text) => {
      partialResponse += text;
      emit({ type: "token", text });
    });
    await messageStream.finalMessage();
    const output = partialResponse;
    const jsonStart = output.indexOf("{");
    const jsonEnd = output.lastIndexOf("}");
    if (jsonStart < 0 || jsonEnd <= jsonStart) throw new Error("The AI response was not valid JSON. Your previous project files are unchanged.");
    const parsed = JSON.parse(output.slice(jsonStart, jsonEnd + 1)) as {
      summary?: string;
      files?: Array<{ path: string; content: string }>;
    };
    if (!Array.isArray(parsed.files) || parsed.files.length > 30) throw new Error("The AI response contained an invalid file list.");
    const nextFiles = { ...currentFiles };
    let totalBytes = Object.entries(currentFiles).reduce((total, [path, file]) => total + path.length + file.content.length, 0);
    for (const file of parsed.files) {
      if (!validFilePath(file.path) || typeof file.content !== "string" || file.content.length > 250_000) {
        throw new Error("The AI returned an invalid file operation. No generated changes were saved.");
      }
      totalBytes += file.path.length + file.content.length;
      if (totalBytes > 750_000) throw new Error("The generated project is too large to store safely. Try asking for a smaller change.");
      nextFiles[file.path] = { content: file.content, language: file.path.split(".").pop() ?? "text" };
      emit({ type: "file", path: file.path, content: file.content });
    }
    await ref.update({ files: nextFiles, updatedAt: FieldValue.serverTimestamp() });
    await snapshot.update({ summary: parsed.summary ?? "Before generation" });
    await ref.collection("snapshots").add({
      files: nextFiles,
      createdAt: FieldValue.serverTimestamp(),
      summary: parsed.summary ?? "Generated project update",
      source: "generation",
    });
    emit({ type: "complete", summary: parsed.summary ?? "Your app has been updated." });
    res.end();
  } catch (error) {
    if (projectRef && partialResponse) {
      try {
        await projectRef.collection("generationRuns").add({
          partialResponse: partialResponse.slice(0, 100_000),
          status: "failed",
          createdAt: FieldValue.serverTimestamp(),
          error: error instanceof Error ? error.message.slice(0, 500) : "Generation failed.",
        });
      } catch {
        // Best-effort preservation; do not mask the original generation error.
      }
    }
    if (streamStarted && !res.writableEnded && !res.destroyed) {
      const message = error instanceof Error ? error.message : "Generation failed.";
      res.write(`data: ${JSON.stringify({ type: "error", message })}\n\n`);
      res.end();
    } else sendError(res, error);
  }
});

export const snapshots = onRequest({ region }, async (req, res) => {
  if (cors(req, res)) return;
  try {
    const { uid } = await authenticated(req);
    const { ref } = await getOwnedProject(uid, req.query.projectId);
    const result = await ref.collection("snapshots").orderBy("createdAt", "desc").limit(30).get();
    res.json({ snapshots: result.docs.map((doc) => ({
      id: doc.id,
      summary: doc.get("summary") ?? "Saved snapshot",
      createdAt: doc.get("createdAt")?.toDate().toISOString() ?? null,
      files: doc.get("files") ?? {},
    })) });
  } catch (error) {
    sendError(res, error);
  }
});

export const restoreSnapshot = onRequest({ region }, async (req, res) => {
  if (cors(req, res)) return;
  try {
    const { uid, body } = await authenticated(req);
    const { ref, data } = await getOwnedProject(uid, body.projectId);
    if (typeof body.snapshotId !== "string") throw new HttpError(400, "A snapshot ID is required.");
    const snapshot = await ref.collection("snapshots").doc(body.snapshotId).get();
    if (!snapshot.exists) throw new HttpError(404, "Snapshot not found.");
    const files = snapshot.get("files") as FileMap;
    await ref.collection("snapshots").add({
      files: data.files ?? {},
      createdAt: FieldValue.serverTimestamp(),
      summary: "Before restoring a previous version",
      source: "restore",
    });
    await ref.update({ files, updatedAt: FieldValue.serverTimestamp() });
    res.json({ restored: true, files });
  } catch (error) {
    sendError(res, error);
  }
});
