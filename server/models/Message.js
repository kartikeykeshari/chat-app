import mongoose from "mongoose";

const messageSchema = new mongoose.Schema({
    senderId: {type: mongoose.Schema.Types.ObjectId, ref: "User", required: true},
    receiverId: {type: mongoose.Schema.Types.ObjectId, ref: "User", required: true},
    text: {type: String, },
    image: {type: String, },
    media: {
        type: { type: String, enum: ["image", "video", "document"] },
        url: String,
        fileName: String,
        mimeType: String,
        size: Number,
        publicId: String,
        resourceType: String,
    },
    location: {
        latitude: Number,
        longitude: Number,
        kind: { type: String, enum: ["current", "live"] },
        liveUntil: Date,
        active: { type: Boolean, default: false },
        updatedAt: Date,
    },
    delivered: {type: Boolean, default: false},
    seen: {type: Boolean, default: false},
    hiddenFor: [{type: mongoose.Schema.Types.ObjectId, ref: "User"}],
    editedAt: {type: Date, default: null}
}, {timestamps: true})

messageSchema.index({ senderId: 1, receiverId: 1, createdAt: 1 });
messageSchema.index({ receiverId: 1, senderId: 1, createdAt: 1 });
messageSchema.index({ receiverId: 1, senderId: 1, seen: 1 });


const Message = mongoose.model("Message", messageSchema);

export default Message;
