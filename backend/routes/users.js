//var express = require('express');
import express from "express";
import userController from "../controllers/userController.js";
import { authenticateToken } from "../middleware/authJWT.js";
import { uploadProfileImage } from "../middleware/uploadProfileImage.js";
var router = express.Router();

//app.js orefix: /users
router.get("/profile", authenticateToken, userController.getProfile); // Felhasználó profiljának lekérése
router.put("/profile", authenticateToken, uploadProfileImage, userController.updateProfile); // Felhasználó profiljának frissítése
router.get("/", userController.getAll); // Összes felhasználó lekérése
router.get("/test", authenticateToken, userController.test); // Test endpoint
router.post("/refresh-token", userController.refreshToken); // Refresh token endpoint
router.post("/logout", userController.logout); // Logout endpoint
router.get("/:id", userController.getById); // Felhasználó lekérése ID alapján

router.post("/", uploadProfileImage, userController.create); // Új felhasználó hozzáadása
router.post("/login", userController.login); // Login

export default router;
