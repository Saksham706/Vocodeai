import mongoose from "mongoose";

const workspaceSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    name: {
      type: String,
      required: true,
    },
    type: {
      type: String,
      default: "general",
    },
    isPinned: {
      type: Boolean,
      default: false,
    },
    r2Prefix: {
      type: String,
      default: null,
    },
    lastSyncedToR2: {
      type: Date,
      default: null,
    },
    runtimes: {
      node: { type: String, default: "20" },
      java: { type: String, default: "17" },
      python: { type: String, default: "system" },
      go: { type: String, default: "" },
    },
    inviteCode: {
      type: String,
      default: null,
      index: true,
    },
    collaborators: [
      {
        userId: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "User",
          required: true,
        },
        email: {
          type: String,
          required: true,
        },
        role: {
          type: String,
          enum: ["editor", "viewer"],
          default: "editor",
        },
        status: {
          type: String,
          enum: ["pending", "accepted"],
          default: "accepted",
        },
        invitedByName: {
          type: String,
          default: "",
        },
        addedAt: {
          type: Date,
          default: Date.now,
        },
      },
    ],
  },
  { timestamps: true }
);

workspaceSchema.index({ userId: 1, isPinned: -1, createdAt: -1 });
workspaceSchema.index({ "collaborators.userId": 1 });

export default mongoose.model("Workspace", workspaceSchema);
