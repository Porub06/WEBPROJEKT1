import { randomUUID } from "node:crypto";
import { mkdir } from "node:fs/promises";
import multer from "multer";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const profileImageDirectory = fileURLToPath(new URL("../public/uploads/profile-images/", import.meta.url));

const storage = multer.diskStorage({
    destination(req, file, callback) {
        mkdir(profileImageDirectory, { recursive: true })
            .then(() => callback(null, profileImageDirectory))
            .catch(callback);
    },
    filename(req, file, callback) {
        callback(null, `${randomUUID()}${path.extname(file.originalname).toLowerCase()}`);
    },
});

export const uploadProfileImage = multer({
    storage,
    limits: { fileSize: 5 * 1024 * 1024, files: 1 },
}).single("profileimage");
