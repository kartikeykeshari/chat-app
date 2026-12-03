import { generateToken } from "../lib/utils.js";
import User from "../models/User.js";
import bcrypt from "bcryptjs";
import cloudinary from "../lib/cloudinary.js";

// Signup a new user
export const signup = async (req, res)=> {
    const { fullName, email, password, confirmPassword, bio } = req.body;

    try{
        if ([fullName, email, password, confirmPassword, bio].some((value) => typeof value !== "string")) {
            return res.status(400).json({success: false, message: "Please complete all fields"})
        }
        const normalizedName = fullName?.trim();
        const normalizedEmail = email?.trim().toLowerCase();
        const normalizedBio = bio?.trim();

        if(!normalizedName || !normalizedEmail || !password || !confirmPassword || !normalizedBio){
            return res.status(400).json({success: false, message: "Please complete all fields"})
        }
        if (password.length < 6) {
            return res.status(400).json({success: false, message: "Password must be at least 6 characters"})
        }
        if (password !== confirmPassword) {
            return res.status(400).json({success: false, message: "Passwords do not match"})
        } 
        const user = await User.findOne({email: normalizedEmail});

        if(user){
            return res.status(409).json({success: false, message: "Account already exists"})
        }

        const salt = await bcrypt.genSalt(10);
        const hashedPassword = await bcrypt.hash(password, salt);

        const newUser = await User.create({
            fullName: normalizedName,
            email: normalizedEmail,
            password: hashedPassword,
            bio: normalizedBio
        });

        const token = generateToken(newUser._id)
        const userData = newUser.toObject();
        delete userData.password;

        res.status(201).json({success: true, userData, token, message: "Account created successfully"})
    } catch (error) {
        console.log(error.message);
        res.status(500).json({success: false, message: "Unable to create account"})
    }
}


// Controller to login a user
export const login = async (req, res)=> {
    try{
        const { email, password } = req.body;
        if (typeof email !== "string" || typeof password !== "string" || !email.trim() || !password) {
            return res.status(400).json({ success: false, message: "Email and password are required" });
        }
        const userData = await User.findOne({ email: email?.trim().toLowerCase() }).select("+password");
        if (!userData) {
            return res.status(401).json({ success: false, message: "Invalid email or password" });
        }

        const isPasswordCorrect = await bcrypt.compare(password, userData.password);

        if (!isPasswordCorrect) {
            return res.status(401).json({ success: false, message: "Invalid email or password" });
        }

        const token = generateToken(userData._id)
        const safeUser = userData.toObject();
        delete safeUser.password;
        res.json({success: true, userData: safeUser, token, message: "Logged in successfully"})
    } catch (error) {
        console.log(error.message);
        res.status(500).json({success: false, message: "Unable to log in"})
    }
}

// Controller to check if user is authenticated
export const checkAuth = (req, res)=>{
    res.json({success: true, user: req.user});
}

// Controller to update user profile details
export const updateProfile = async (req, res)=>{
    try {
        const {profilePic, bio, fullName} = req.body;

        const userId = req.user._id;
        let updatedUser;

        if (!profilePic) {
            updatedUser = await User.findByIdAndUpdate(
                userId,
                { bio, fullName },
                { new: true, runValidators: true }
            );
        } else {
            const upload = await cloudinary.uploader.upload(profilePic);

            updatedUser = await User.findByIdAndUpdate(
                userId,
                { profilePic: upload.secure_url, bio, fullName },
                { new: true, runValidators: true }
            );
        }
        updatedUser = updatedUser?.toObject();
        if (updatedUser) delete updatedUser.password;
        res.json({success: true, user: updatedUser})
    } catch (error) {
        console.log(error.message);
        res.status(500).json({success: false, message: "Unable to update profile"})
    }
}
