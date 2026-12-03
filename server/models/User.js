import mongoose from "mongoose";

const userSchema = new mongoose.Schema({
    email: {type: String, unique: true, sparse: true, lowercase: true, trim: true},
    phone: {type: String, unique: true, sparse: true, trim: true},
    fullName: {type: String, required: true, trim: true},
    password: {type: String, minlength: 6, select: false},
    profilePic: { type: String, default: "" },
    bio: { type: String, default: "" }
}, {timestamps: true})



const User = mongoose.model("User", userSchema);

export default User;
