import path from "path";
import mongoose from "mongoose";
import jwt from "jsonwebtoken";
import Chat from "../models/Chat.js";
import FileNode from "../models/FileNode.js";
import User from "../models/User.js";
import Workspace from "../models/Workspace.js";
import { askAI, verifyAIKey } from "../services/aiService.js";
import { parseAI } from "../utils/aiParser.js";
import { executeAI } from "../services/aiExecutor.js";
import * as fileService from "../services/fileService.js";
import * as r2Service from "../services/r2Service.js";
import { getWorkspacesRoot } from "../config/paths.js";
import {
  getGoogleAIAccountStatus,
  getValidGoogleAccessToken,
} from "../utils/googleAuthHelper.js";
import { getPlanConfig, getEffectivePlanId } from "../config/plans.js";
import { installRuntimeForWorkspace } from "../services/runtimeService.js";

async function clearLegacyAICredentials(userId) {
  if (!userId || !mongoose.Types.ObjectId.isValid(String(userId))) return;
  await User.collection.updateOne(
    { _id: new mongoose.Types.ObjectId(String(userId)) },
    {
      $unset: {
        aiCredentials: "",
        activeAiConfig: "",
        aiGoogleId: "",
        aiGoogleEmail: "",
        aiGoogleAccessToken: "",
        aiGoogleRefreshToken: "",
        googleAiAuthorized: "",
      },
    }
  );
}

export async function handleAI(req, res) {
  try {
    const {
      message,
      workspaceId,
      activeFile,
      attachments = [],
      provider = "gemini",
      model = "gemini-3.8-flash",
      apiKey,
      apiKeys,
      backupKeys,
      behaviorProfile = "balanced",
      customInstructions = "",
    } = req.body;
    const userId = String(req.user.id || req.user._id);

    if (!message || !workspaceId) {
      return res
        .status(400)
        .json({ error: "message and workspaceId are required" });
    }

    let workspace;
    try {
      workspace = await Workspace.findOne({ _id: workspaceId, userId }).select("_id").lean();
    } catch {
      return res.status(400).json({ error: "Invalid workspaceId." });
    }
    if (!workspace) {
      return res.status(404).json({ error: "Workspace not found for this account." });
    }

    const workspacePath = path.join(
      getWorkspacesRoot(),
      userId,
      String(workspaceId)
    );

    /* ================= CHECK PLAN-BASED DAILY AI QUOTA LIMIT ================= */
    const todayKey = new Date().toISOString().slice(0, 10);
    const hasByok = Boolean(
      (typeof apiKey === "string" && apiKey.trim()) ||
      (Array.isArray(apiKeys) && apiKeys.some((k) => typeof k === "string" && k.trim()))
    );
    let userDoc = null;
    let planConfig = getPlanConfig("free");
    try {
      userDoc = await User.findById(userId);
      if (userDoc) {
        planConfig = getPlanConfig(userDoc);
        if (!userDoc.aiDailyUsage || userDoc.aiDailyUsage.date !== todayKey) {
          userDoc.aiDailyUsage = {
            date: todayKey,
            count: 0,
            lifetimeCount: userDoc.aiDailyUsage?.lifetimeCount || 0,
          };
        }

        const aiLimit = planConfig.limits.aiDailyLimit;
        if (!hasByok && aiLimit !== -1 && userDoc.aiDailyUsage.count >= aiLimit) {
          return res.status(429).json({
            error: `Daily AI request limit reached (${aiLimit}/${aiLimit} requests used today on the ${planConfig.name} plan). Upgrade your plan or use your own API key (BYOK).`,
            limitReached: true,
            planId: planConfig.id,
            dailyLimit: aiLimit,
            remainingRequests: 0,
          });
        }
      }
    } catch (quotaErr) {
      console.warn("Could not check user quota:", quotaErr.message);
    }

    /* ================= EXTRACT ATTACHMENTS ================= */
    const images = [];
    let attachedContentContext = "";

    if (Array.isArray(attachments) && attachments.length > 0) {
      for (const att of attachments) {
        // 1. Attached Images
        if (att.type === "image" && att.previewUrl) {
          images.push({
            name: att.name || "screenshot.png",
            url: att.previewUrl,
          });
        }
        // 2. Attached Files
        else if (att.type === "file") {
          let fileBody = att.content;
          if (!fileBody && att.path) {
            const node = await FileNode.findOne({
              workspaceId,
              path: att.path,
            }).lean();
            fileBody = node?.content || "";
          }
          if (fileBody !== undefined && fileBody !== null) {
            attachedContentContext += `\n\n=== ATTACHED FILE: ${att.path || att.name} ===\n${fileBody.slice(0, 8000)}`;
          }
        }
        // 3. Attached Folders
        else if (att.type === "folder") {
          if (att.path) {
            const clean = att.path.replace(/^[\\\/]+/, "");
            const escaped = clean.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
            const folderNodes = await FileNode.find({
              workspaceId,
              path: { $regex: `^${escaped}(/|$)` },
              type: "file",
            }).limit(20).lean();

            attachedContentContext += `\n\n=== ATTACHED FOLDER: ${att.path || att.name} ===\n`;
            if (folderNodes.length > 0) {
              for (const fn of folderNodes) {
                attachedContentContext += `--- ${fn.path} ---\n${(fn.content || "").slice(0, 1500)}\n\n`;
              }
            } else {
              attachedContentContext += `(empty folder)\n`;
            }
          }
        }
      }
    }

    /* ================= WORKSPACE CONTEXT ================= */
    let workspaceContext = "";
    try {
      const allFiles = await FileNode.find({ workspaceId, type: "file" })
        .select("path name content")
        .limit(40)
        .lean();

      const MANIFEST_REGEX = /(?:^|\/)(?:package\.json|requirements\.txt|pyproject\.toml|pom\.xml|build\.gradle|go\.mod|Cargo\.toml)$/i;
      const prioritized = [
        ...allFiles.filter((f) => activeFile && f.path === activeFile),
        ...allFiles.filter((f) => MANIFEST_REGEX.test(f.path) && f.path !== activeFile),
        ...allFiles.filter((f) => !MANIFEST_REGEX.test(f.path) && f.path !== activeFile),
      ].slice(0, 12);

      if (prioritized.length > 0) {
        workspaceContext = prioritized
          .map((f) => {
            const preview = f.content ? f.content.slice(0, 2000) : "(empty)";
            const isTarget = activeFile && f.path === activeFile ? " [CURRENTLY ACTIVE IN EDITOR]" : "";
            return `--- ${f.path}${isTarget} ---\n${preview}`;
          })
          .join("\n\n");
      }
    } catch (ctxErr) {
      console.warn("Could not load workspace context:", ctxErr.message);
    }

    if (attachedContentContext) {
      workspaceContext = `${workspaceContext}\n\n${attachedContentContext}`;
    }

    /* ================= CHAT HISTORY ================= */
    const chats = await Chat.find({
      userId,
      workspaceId,
    })
      .sort({ createdAt: 1 })
      .limit(10);

    const history = chats.map((c) => ({
      role: c.role,
      content: c.content,
    }));

    /* ================= AI INFERENCE ================= */
    const aiRaw = await askAI({
      message,
      history,
      workspaceContext,
      images,
      provider,
      model,
      apiKey,
      apiKeys,
      backupKeys,
      behaviorProfile,
      customInstructions,
    });

    const parsed = parseAI(aiRaw);

    /* ================= EXECUTE ACTIONS ================= */
    const result = await executeAI({
      userId,
      workspaceId,
      workspacePath,
      command: parsed,
    });

    /* ================= SAVE CHAT ================= */
    const chatAction = parsed.actions.find((a) => a.action === "chat");
    let summary = chatAction?.message;

    // Prevent raw JSON from being saved or displayed as chat text
    if (!summary || summary.trim().startsWith("{") || summary.trim().startsWith("[")) {
      const createdFiles = parsed.actions
        .filter((a) => a.action === "create_file" || a.action === "write_file")
        .map((a) => a.path);

      const runAction = parsed.actions.find(
        (a) => a.action === "run_code" || a.action === "terminal"
      );
      const runtimeAction = parsed.actions.find(
        (a) => a.action === "change_runtime" || a.action === "install_runtime"
      );

      if (createdFiles.length > 0) {
        summary = `Created ${createdFiles.join(", ")} with the requested code.`;
      } else if (runtimeAction) {
        const rtMsg = (result?.results || []).find(
          (r) => typeof r === "string" && (r.startsWith("Installed ") || r.startsWith("Failed to install"))
        );
        summary = rtMsg || `Installed ${runtimeAction.tool || "runtime"} ${runtimeAction.version || ""} in your workspace.`;
      } else if (runAction) {
        summary = `Running ${runAction.path || runAction.command || "command"} in terminal...`;
      } else {
        summary = "Code task completed successfully.";
      }
    }

    await Chat.create({
      userId,
      workspaceId,
      role: "user",
      content: message,
    });

    await Chat.create({
      userId,
      workspaceId,
      role: "assistant",
      content: summary,
    });

    // Increment user's persistent daily quota counter (only when using platform quota)
    if (userDoc && !hasByok) {
      try {
        userDoc.aiDailyUsage.count = (userDoc.aiDailyUsage.count || 0) + 1;
        userDoc.aiDailyUsage.lifetimeCount = (userDoc.aiDailyUsage.lifetimeCount || 0) + 1;
        await userDoc.save();
      } catch (saveErr) {
        console.warn("Could not increment user AI daily usage:", saveErr.message);
      }
    }

    res.json({
      success: true,
      ai: parsed,
      result,
      reply: summary,
    });
  } catch (err) {
    // Avoid logging Axios request config, which contains the user's Authorization header.
    console.error("AI ERROR:", err.response?.data?.error?.message || err.message || "AI request failed");
    res.status(500).json({ error: err.message });
  }
}

/* ================= DELETE CHAT HISTORY ================= */
export async function deleteChatHistory(req, res) {
  try {
    const userId = req.user.id;
    const { workspaceId } = req.params;

    const filter = { userId };
    if (workspaceId && workspaceId !== "all") {
      filter.workspaceId = workspaceId;
    }

    const result = await Chat.deleteMany(filter);

    res.json({ success: true, deletedCount: result.deletedCount });
  } catch (err) {
    console.error("DELETE CHAT ERROR:", err);
    res.status(500).json({ error: "Failed to delete chat history: " + err.message });
  }
}

/* ================= VOCO VOICE AI ASSISTANT ================= */
export async function handleVoiceAI(req, res) {
  try {
    const {
      message = "",
      audioBase64 = null,
      audioMimeType = "audio/webm",
      workspaceId,
      activeFile,
      history = [],
      transcribeOnly = false,
    } = req.body;
    const hasAudio = typeof audioBase64 === "string" && audioBase64.length > 0;
    if ((!message || !message.trim()) && !hasAudio) {
      return res.status(400).json({ error: "Message or audio is required." });
    }

    // Fast transcription-only path for VAD fallback in VoiceInput / VocaChatbot
    if (transcribeOnly && hasAudio) {
      const transcribed = await askAI({
        message: "Transcribe the spoken audio verbatim.",
        audio: { data: audioBase64, mimeType: audioMimeType },
        systemPromptOverride:
          "You are a precise speech-to-text transcriber. Output ONLY the exact spoken words verbatim, with no quotes, labels, or commentary. If the audio is silent or unintelligible, output an empty string.",
        maxTokens: 200,
      });
      const text = (typeof transcribed === "string" ? transcribed : "").trim();
      return res.json({ success: true, transcript: text, reply: text });
    }

    // Run quota user lookup and workspace file tree fetch in parallel to minimize latency
    const vocaTodayKey = new Date().toISOString().slice(0, 10);
    let uid = null;
    try {
      const authHeader = req.headers.authorization || "";
      const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
      if (token && token !== "demo-token" && !token.startsWith("demo-") && process.env.JWT_SECRET) {
        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        const candidateId = decoded?.id || decoded?._id;
        if (candidateId && mongoose.Types.ObjectId.isValid(String(candidateId))) {
          uid = candidateId;
        }
      }
    } catch {
      // Non-fatal if token is expired or absent
    }

    const hasValidWorkspace =
      workspaceId && mongoose.Types.ObjectId.isValid(String(workspaceId));

    const [vocaUserDoc, nodes] = await Promise.all([
      uid ? User.findById(uid).catch(() => null) : Promise.resolve(null),
      hasValidWorkspace
        ? FileNode.find({ workspaceId }).select("path name type").limit(60).lean().catch(() => [])
        : Promise.resolve([]),
    ]);

    if (vocaUserDoc) {
      const vPlan = getPlanConfig(vocaUserDoc);
      if (!vocaUserDoc.vocaDailyUsage || vocaUserDoc.vocaDailyUsage.date !== vocaTodayKey) {
        vocaUserDoc.vocaDailyUsage = {
          date: vocaTodayKey,
          count: 0,
          lifetimeCount: vocaUserDoc.vocaDailyUsage?.lifetimeCount || 0,
        };
      }
      const vLimit = vPlan.limits.vocaDailyLimit;
      if (vLimit !== -1 && vocaUserDoc.vocaDailyUsage.count >= vLimit) {
        return res.status(429).json({
          error: `Daily Voco AI voice limit reached (${vLimit}/${vLimit} commands today on the ${vPlan.name} plan). Upgrade to Pro or Ultra for more voice commands.`,
          vocaLimitReached: true,
          planId: vPlan.id,
          vocaDailyLimit: vLimit,
        });
      }
    }

    // Optional workspace context if workspaceId is supplied (compact paths + active/target file only for ultra-low latency)
    let workspaceFileList = "";
    let targetFileNode = null;

    if (nodes && nodes.length > 0) {
      workspaceFileList = nodes
        .map((n) => `${n.type === "folder" ? "[DIR]" : "[FILE]"} ${n.path}`)
        .join("\n");

      const msgLower = (message || "").toLowerCase();
      let matchedNode = null;

      // Prioritize explicit filename match in user's message, then activeFile
      for (const n of nodes) {
        if (n.type !== "file") continue;
        const fName = (n.name || n.path.split("/").pop() || "").toLowerCase();
        const fPath = (n.path || "").toLowerCase();
        const fBase = fName.replace(/\.[^.]+$/, "");
        if (
          msgLower.includes(fName) ||
          msgLower.includes(fPath) ||
          (fBase.length > 2 && msgLower.includes(fBase))
        ) {
          matchedNode = n;
          break;
        }
      }

      if (!matchedNode && activeFile) {
        matchedNode = nodes.find(
          (n) => n.type === "file" && (n.path === activeFile || n.name === activeFile)
        );
      }

      if (matchedNode) {
        targetFileNode = await FileNode.findOne({
          workspaceId,
          path: matchedNode.path,
        })
          .select("path name content")
          .lean()
          .catch(() => null);
      }
    }

    const targetFileSnippet = targetFileNode
      ? `\n\n=== TARGET FILE (${targetFileNode.path}) ===\n${(targetFileNode.content || "(empty file)").slice(0, 5000)}\n=== END TARGET FILE ===\n`
      : "";

    const isLikelyCodeEdit =
      /\b(write|edit|update|modify|refactor|fix|add|comment|create|implement|generate)\b/i.test(
        message || ""
      );

    const voiceSystemPrompt = `You are Voco, the fast, precise Voice AI Assistant for the VocodeAI Cloud IDE.
Active file: ${activeFile || targetFileNode?.path || "None"}
Workspace tree:
${workspaceFileList || "(empty workspace)"}${targetFileSnippet}

STRICT RESPONSE RULES:
1. SHORT & DIRECT: Always reply in 1-2 short, crisp spoken sentences (under 30 words) unless the user explicitly asks for a detailed explanation. Never introduce yourself unless asked "Who are you?".
2. ALWAYS EXECUTE PROJECT COMMANDS: Whenever the user asks to open, close, delete, create, edit, run, save, switch, or install anything in the project, do it and append the exact ACTION tag at the end:
   ACTION: {"type": "<action-type>", "payload": {...}}

SUPPORTED ACTIONS:
- Files:
  * open-file: {"name": "FILE_PATH_OR_NAME"}
  * close-file: {"name": "FILE_PATH_OR_NAME_OR_EMPTY_FOR_ACTIVE"}
  * close-all-tabs: {}
  * create-file: {"path": "FILE_PATH", "content": "INITIAL_CODE_IF_REQUESTED"}
  * write-file: {"path": "FILE_PATH", "content": "COMPLETE_UPDATED_FILE_CONTENT"}
  * delete-file: {"path": "FILE_PATH", "name": "FILE_NAME"}
  * save-file: {}
- Folders:
  * open-folder: {"name": "FOLDER_NAME"}
  * create-folder: {"name": "FOLDER_NAME"}
  * delete-folder: {"path": "FOLDER_PATH", "name": "FOLDER_NAME"}
- Run & Terminal:
  * run-code: {"target": "FILE_PATH_OR_EMPTY"}
  * run-project: {}
  * open-terminal / close-terminal / new-terminal / clear-terminal / maximize-terminal / restore-terminal: {}
- Runtime / Version Change (Node, Python, Java, Go, etc.):
  * change-runtime: {"tool": "node|python|java|go", "version": "17|3.11|21|1.22"}
  (Use this when user says "install node 17", "change python to 3.11", "switch java version to 21", etc.)
- IDE Panels & Views (open or close anything):
  * open-explorer / close-explorer / toggle-explorer: {}
  * open-search / open-git / open-debug / open-extensions: {}
  * open-ai / close-ai / toggle-ai: {}
  * open-settings / close-settings / toggle-settings: {}
  * open-preview / close-preview: {}
  * open-output / open-problems: {}
  * open-command-palette / close-command-palette: {}
  * split-editor / close-split-editor: {}
  * toggle-theme: {}
- Navigation:
  * open-dashboard / open-docs / open-home: {}

3. When modifying code in write-file or create-file, output the COMPLETE file content inside payload.content, give a 1-sentence spoken confirmation, and end with the ACTION tag.
4. Never invent fake URLs.${hasAudio ? `\n5. AUDIO INPUT: You are receiving raw spoken audio. If the audio is silent, background noise, breathing, room echo, or does NOT contain clear intentional speech, output ONLY: NO_SPEECH and nothing else (do NOT guess or invent a command). Otherwise, first line MUST be "TRANSCRIPT: <exact words spoken by user>", followed on the next line by your 1-2 sentence spoken response and optional ACTION tag.` : ""}`;

    const aiRaw = await askAI({
      message: message || (hasAudio ? "Transcribe and execute this voice command." : ""),
      audio: hasAudio ? { data: audioBase64, mimeType: audioMimeType } : null,
      history,
      systemPromptOverride: voiceSystemPrompt,
      maxTokens: isLikelyCodeEdit ? 4096 : hasAudio ? 1500 : 200,
    });

    let rawReply = typeof aiRaw === "string" ? aiRaw : JSON.stringify(aiRaw);

    if (hasAudio && /^\s*NO_SPEECH\b/i.test(rawReply)) {
      return res.json({
        success: true,
        noSpeech: true,
        reply: "",
        action: null,
      });
    }

    let detectedAction = null;

    // Check if the AI returned an ACTION tag (robust against backticks, colons, newlines)
    const actionRegex = /(?:^|\n)\s*ACTION(?:\s*:)?\s*(?:```(?:json)?\s*)?(\{[\s\S]*\})(?:\s*```)?\s*$/i;
    const actionMatch = rawReply.match(actionRegex);
    if (actionMatch) {
      try {
        detectedAction = JSON.parse(actionMatch[1].trim());
      } catch (e) {
        try {
          const jsonMatch = actionMatch[1].match(/\{[\s\S]*"type"[\s\S]*\}/);
          if (jsonMatch) detectedAction = JSON.parse(jsonMatch[0]);
        } catch {}
      }
    }

    // Normalize action type (hyphens vs underscores)
    if (detectedAction?.type) {
      detectedAction.type = detectedAction.type.replace(/_/g, "-");
    }

    // Secondary fallback: deduce directly from user message intent if AI omitted ACTION tag
    if (!detectedAction) {
      const lowerMsg = (message || "").toLowerCase().trim();
      const rtMatch = lowerMsg.match(
        /(?:install|switch|change|set|use|update|upgrade|downgrade)\s+(?:the\s+)?(node(?:\.?js)?|python3?|java|jdk|go(?:lang)?)\s+(?:version\s+)?(?:to\s+)?v?([0-9]+(?:\.[0-9]+)*)/i
      );
      if (rtMatch) {
        detectedAction = {
          type: "change-runtime",
          payload: { tool: rtMatch[1], version: rtMatch[2] },
        };
      } else if (/(?:delete|remove|trash)\s+(?:the\s+)?folder\s+["']?([a-zA-Z0-9_\-./]+)["']?/i.test(lowerMsg)) {
        const m = lowerMsg.match(/(?:delete|remove|trash)\s+(?:the\s+)?folder\s+["']?([a-zA-Z0-9_\-./]+)["']?/i);
        if (m?.[1]) {
          detectedAction = { type: "delete-folder", payload: { path: m[1], name: m[1] } };
        }
      } else if (/^(?:(?:hey|hi|ok)?\s*voco[,.]?\s*)?(?:delete|remove|destroy|trash)\s+(?:the\s+)?(?:file\s+)?([a-zA-Z0-9_\-./]+(?:\.[a-zA-Z0-9]+)?)/i.test(lowerMsg)) {
        const delM = lowerMsg.match(/(?:delete|remove|destroy|trash)\s+(?:the\s+)?(?:file\s+)?([a-zA-Z0-9_\-./]+(?:\.[a-zA-Z0-9]+)?)/i);
        const fileName = delM?.[1]?.replace(/\s+file$/i, "")?.trim();
        if (fileName) {
          detectedAction = { type: "delete-file", payload: { path: fileName, name: fileName } };
        }
      } else if (/^(?:(?:hey|hi|ok)?\s*voco[,.]?\s*)?(?:open|show|edit|view|display)\s+(?:the\s+)?(?:file\s+)?([a-zA-Z0-9_\-./]+(?:\.[a-zA-Z0-9]+)?)/i.test(lowerMsg)) {
        const fileM = lowerMsg.match(/(?:open|show|edit|view|display)\s+(?:the\s+)?(?:file\s+)?([a-zA-Z0-9_\-./]+(?:\.[a-zA-Z0-9]+)?)/i);
        const fileName = fileM?.[1]?.replace(/\s+file$/i, "")?.trim();
        if (
          fileName &&
          !["terminal", "folder", "dashboard", "explorer", "git", "preview", "settings", "ai", "output", "problems", "search", "debug", "extensions"].includes(fileName)
        ) {
          detectedAction = { type: "open-file", payload: { name: fileName } };
        }
      } else if (/(?:close|exit|hide)\s+(?:the\s+)?(?:current\s+|active\s+)?(?:file|tab)/i.test(lowerMsg)) {
        detectedAction = { type: "close-file", payload: { name: activeFile || "" } };
      } else if (/(?:run|execute|start|compile)\s+(?:the\s+)?(?:current\s+|opened\s+|this\s+)?(?:file|code)/i.test(lowerMsg)) {
        detectedAction = { type: "run-code", payload: { target: activeFile || "" } };
      } else if (/(?:open|show|start|launch)\s+(?:the\s+)?terminal/i.test(lowerMsg)) {
        detectedAction = { type: "open-terminal", payload: {} };
      } else if (/(?:close|hide|exit|minimize)\s+(?:the\s+)?terminal/i.test(lowerMsg)) {
        detectedAction = { type: "close-terminal", payload: {} };
      } else if (/(?:open|show)\s+(?:the\s+)?preview/i.test(lowerMsg)) {
        detectedAction = { type: "open-preview", payload: {} };
      } else if (/(?:close|hide)\s+(?:the\s+)?preview/i.test(lowerMsg)) {
        detectedAction = { type: "close-preview", payload: {} };
      }
    }

    // Execute file modifications / deletions / runtime changes on backend storage and MongoDB
    let runtimeInstallResult = null;
    if (detectedAction && workspaceId) {
      const actType = (detectedAction.type || "").replace(/_/g, "-");
      let targetPath = detectedAction.payload?.path || detectedAction.payload?.name || "";
      const content = detectedAction.payload?.content;

      // Resolve relative path if needed
      if (targetFileNode && !targetPath.includes("/") && targetFileNode.path.includes("/")) {
        if (targetFileNode.name?.toLowerCase() === targetPath.toLowerCase()) {
          targetPath = targetFileNode.path;
          if (detectedAction.payload) detectedAction.payload.path = targetPath;
        }
      }

      let uid = req.user?.id || req.user?._id;
      if (!uid && req.headers?.authorization?.startsWith("Bearer ")) {
        try {
          const token = req.headers.authorization.split(" ")[1];
          const decoded = jwt.verify(token, process.env.JWT_SECRET);
          uid = decoded?.id || decoded?._id;
        } catch {}
      }
      if (!uid) {
        try {
          const wsDoc = await Workspace.findById(workspaceId).select("userId").lean();
          if (wsDoc?.userId) uid = String(wsDoc.userId);
        } catch {}
      }

      if (uid && actType === "change-runtime") {
        const tool = detectedAction.payload?.tool || detectedAction.payload?.runtime;
        const version = detectedAction.payload?.version;
        if (tool && version) {
          try {
            runtimeInstallResult = await installRuntimeForWorkspace({
              userId: uid,
              workspaceId,
              tool,
              version,
              manager: detectedAction.payload?.manager,
            });
            detectedAction.payload = {
              ...(detectedAction.payload || {}),
              tool: runtimeInstallResult.tool,
              version: runtimeInstallResult.version,
              installed: true,
              runtimes: runtimeInstallResult.runtimes,
              output: runtimeInstallResult.output,
            };
          } catch (rtErr) {
            console.warn("Voice AI could not change runtime:", rtErr.message);
            detectedAction.payload = {
              ...(detectedAction.payload || {}),
              installed: false,
              error: rtErr.message,
            };
          }
        }
      } else if (uid && targetPath) {
        const cleanPath = targetPath.replace(/^[\\\/]+/, "");
        if (actType === "write-file" || actType === "create-file") {
          try {
            fileService.createFile(uid, workspaceId, cleanPath);
            if (content !== undefined) {
              fileService.saveFile(uid, workspaceId, cleanPath, content);
            }
            await FileNode.findOneAndUpdate(
              { workspaceId, path: cleanPath },
              { workspaceId, path: cleanPath, type: "file", content: content || "" },
              { upsert: true, new: true }
            );
          } catch (fileErr) {
            console.warn("Voice AI could not write file:", fileErr.message);
          }
        } else if (actType === "create-folder") {
          try {
            fileService.createFolder(uid, workspaceId, cleanPath);
            await FileNode.findOneAndUpdate(
              { workspaceId, path: cleanPath },
              { workspaceId, path: cleanPath, type: "folder" },
              { upsert: true, new: true }
            );
          } catch (folderErr) {
            console.warn("Voice AI could not create folder:", folderErr.message);
          }
        } else if (actType === "delete-file" || actType === "delete-folder") {
          try {
            const escaped = cleanPath.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
            fileService.deleteNode(uid, workspaceId, cleanPath);
            await FileNode.deleteMany({
              $or: [{ workspaceId }, { workspaceId: String(workspaceId) }],
              path: { $regex: `^${escaped}(/|$)` },
            });
            await r2Service.deleteFileFromR2(uid, workspaceId, cleanPath).catch(() => {});
          } catch (delErr) {
            console.warn("Voice AI could not delete node:", delErr.message);
          }
        }
      }
    }

    let extractedTranscript = null;
    if (hasAudio) {
      const trMatch = rawReply.match(/^\s*TRANSCRIPT\s*:\s*(.+?)(?:\r?\n|$)/i);
      if (trMatch) {
        extractedTranscript = trMatch[1].trim();
        rawReply = rawReply.slice(trMatch[0].length).trim();
      }
    }

    // Clean up reply: strip ACTION tags, JSON blocks, and code fences so they NEVER leak to voice or UI
    let cleanReply = rawReply
      .replace(/^\s*TRANSCRIPT\s*:\s*.*(?:\r?\n|$)/im, "")
      .replace(/(?:^|\n)\s*ACTION(?:\s*:\s*|\s+)?[\s\S]*$/i, "")
      .replace(/\bACTION\b\s*:?/gi, "")
      .replace(/```(?:json)?[\s\S]*?```/gi, "")
      .trim();

    // Clean up any remaining JSON wrappers or artifacts
    if (cleanReply.startsWith("{") && cleanReply.endsWith("}")) {
      try {
        const parsedJson = JSON.parse(cleanReply);
        if (parsedJson.actions) {
          const chatAct = parsedJson.actions.find((a) => a.action === "chat");
          cleanReply = chatAct?.message || "I processed that command for your workspace.";
        }
      } catch {}
    }

    // Strip self-introductions if the user did not explicitly ask who Voco is
    const isAskingIdentity = /(?:who\s+(?:are\s+you|is\s+voco)|what\s+is\s+your\s+name|what\s+are\s+you|introduce\s+yourself)/i.test(extractedTranscript || message);
    if (!isAskingIdentity) {
      cleanReply = cleanReply
        .replace(/^(?:(?:hello|hey|hi)[,\s]*)?(?:I'm|I am)\s+Voco[,\w\s]*?(?:\.|\!|\:|\—|-)\s*/i, "")
        .replace(/^(?:(?:hello|hey|hi)[,\s]*)?as\s+Voco[,\w\s]*?(?:\.|\!|\:|\—|-)\s*/i, "")
        .replace(/^(?:I'm|I am)\s+your\s+(?:voice\s+)?(?:AI\s+)?assistant[,\w\s]*?(?:\.|\!|\:|\—|-)\s*/i, "")
        .trim();
    }

    if (runtimeInstallResult) {
      cleanReply = runtimeInstallResult.success
        ? `Installed and activated ${runtimeInstallResult.tool} ${runtimeInstallResult.version} in your workspace.`
        : `Could not install ${runtimeInstallResult.tool} ${runtimeInstallResult.version}: ${runtimeInstallResult.error || "check terminal"}.`;
    } else if (!cleanReply && detectedAction) {
      cleanReply = `Done. Executed ${detectedAction.type.replace(/-/g, " ")}.`;
    }

    if (vocaUserDoc) {
      try {
        vocaUserDoc.vocaDailyUsage.count = (vocaUserDoc.vocaDailyUsage.count || 0) + 1;
        vocaUserDoc.vocaDailyUsage.lifetimeCount = (vocaUserDoc.vocaDailyUsage.lifetimeCount || 0) + 1;
        await vocaUserDoc.save();
      } catch (saveErr) {
        console.warn("Could not increment user Voco daily usage:", saveErr.message);
      }
    }

    return res.json({
      success: true,
      reply: cleanReply,
      ...(extractedTranscript ? { transcript: extractedTranscript } : {}),
      action: detectedAction,
    });
  } catch (err) {
    console.error("VOICE AI ERROR:", err.message);
    return res.status(500).json({
      error: err.message || "Failed to process voice AI request.",
      fallback: "I'm ready to help you code, run terminal commands, and navigate your workspace.",
    });
  }
}

export const handleVocaAI = handleVoiceAI;
/* ================= REUSE GOOGLE SIGN-IN FOR GEMINI ================= */
export async function getGoogleAccountStatus(req, res) {
  try {
    const userId = String(req.user.id || req.user._id);
    return res.json(await getGoogleAIAccountStatus(userId));
  } catch (err) {
    return res.status(500).json({ error: "Could not check Google sign-in status." });
  }
}

export async function handleVerifyKey(req, res) {
  try {
    const { provider = "gemini", apiKey } = req.body;
    const verification = await verifyAIKey({ provider, apiKey });
    return res.json(verification);
  } catch (err) {
    return res.status(400).json({ success: false, error: err.message });
  }
}

export async function handleVerifyGoogleAI(req, res) {
  try {
    const { apiKey, projectId } = req.body;
    const verification = await verifyAIKey({ provider: "gemini", apiKey: apiKey || projectId });
    return res.json(verification);
  } catch (err) {
    return res.status(400).json({ success: false, error: err.message });
  }
}

/* ================= GET SAVED USER AI CREDENTIALS ================= */
export async function getAICredentials(req, res) {
  try {
    const userId = req.user?.id || req.user?._id;
    if (userId) {
      // Remove provider credentials and Google model OAuth tokens written by older versions.
      await clearLegacyAICredentials(userId);
    }
    return res.json({ activeConfig: null, savedProviders: {} });
  } catch (err) {
    return res.json({ activeConfig: null, savedProviders: {} });
  }
}

/* ================= DISCONNECT AI CREDENTIAL ================= */
export async function disconnectAICredential(req, res) {
  try {
    const userId = req.user?.id || req.user?._id;
    if (userId) {
      await clearLegacyAICredentials(userId);
    }
    return res.json({ success: true, message: "AI provider disconnected." });
  } catch (err) {
    return res.status(500).json({ error: "Failed to disconnect AI provider." });
  }
}

/* ================= GET AI USAGE & QUOTA STATS ================= */
export async function getAIUsageStats(req, res) {
  try {
    const userId = String(req.user.id || req.user._id);
    const todayKey = new Date().toISOString().slice(0, 10);

    const userDoc = await User.findById(userId).lean();
    let todayCount = 0;
    let totalCount = 0;

    if (userDoc?.aiDailyUsage) {
      if (userDoc.aiDailyUsage.date === todayKey) {
        todayCount = userDoc.aiDailyUsage.count || 0;
      }
      totalCount = userDoc.aiDailyUsage.lifetimeCount || todayCount;
    } else {
      // Fallback for initial sync
      const startOfDay = new Date();
      startOfDay.setHours(0, 0, 0, 0);
      todayCount = await Chat.countDocuments({ userId, role: "user", createdAt: { $gte: startOfDay } });
      totalCount = await Chat.countDocuments({ userId, role: "user" });
    }

    const planId = getEffectivePlanId(userDoc);
    const planConfig = getPlanConfig(planId);
    const dailyLimit = planConfig.limits.aiDailyLimit;
    const remaining = dailyLimit === -1 ? 999999 : Math.max(0, dailyLimit - todayCount);

    let vocaTodayCount = 0;
    let vocaTotalCount = 0;
    if (userDoc?.vocaDailyUsage) {
      if (userDoc.vocaDailyUsage.date === todayKey) {
        vocaTodayCount = userDoc.vocaDailyUsage.count || 0;
      }
      vocaTotalCount = userDoc.vocaDailyUsage.lifetimeCount || vocaTodayCount;
    }
    const vocaDailyLimit = planConfig.limits.vocaDailyLimit;
    const vocaRemaining = vocaDailyLimit === -1 ? -1 : Math.max(0, vocaDailyLimit - vocaTodayCount);

    const now = new Date();
    const nextMidnight = new Date();
    nextMidnight.setHours(24, 0, 0, 0);
    const diffMs = nextMidnight - now;
    const hoursLeft = Math.floor(diffMs / (1000 * 60 * 60));
    const minsLeft = Math.floor((diffMs % (1000 * 60 * 60)) / (1000 * 60));

    return res.json({
      success: true,
      planId,
      planName: planConfig.name,
      todayRequests: todayCount,
      totalRequests: totalCount,
      dailyLimit,
      remainingRequests: remaining,
      vocaTodayRequests: vocaTodayCount,
      vocaTotalRequests: vocaTotalCount,
      vocaDailyLimit,
      vocaRemainingRequests: vocaRemaining,
      resetIn: `${hoursLeft}h ${minsLeft}m`,
      status: remaining > 0 ? "Optimal" : "Limit Reached",
      quotaPercentage: dailyLimit > 0 ? Math.min(100, Math.round((todayCount / dailyLimit) * 100)) : 0,
      rpmLimit: planId === "ultra" ? 60 : planId === "pro" ? 30 : 15,
      maxTokens: planId === "ultra" ? 16384 : planId === "pro" ? 8192 : 4096,
      avgLatency: "0.8s",
      managedBackendKeys: true,
      sequentialFailover: true,
    });
  } catch (err) {
    console.error("GET AI USAGE ERROR:", err);
    return res.status(500).json({ error: "Failed to get AI usage statistics." });
  }
}
