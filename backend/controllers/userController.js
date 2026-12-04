import userModel from "../models/userModel.js"; //USERS IMPORTALAS
import bcrypt from "bcrypt"; //JELSZOTITKOSITAS
import jwt from "jsonwebtoken"; //TOKEN
import { unlink } from "node:fs/promises";
import path from "node:path";
import { profileImageDirectory } from "../middleware/uploadProfileImage.js";

async function removeProfileImage(filename) {
    if (!filename || path.basename(filename) !== filename) {
        return;
    }

    try {
        await unlink(path.join(profileImageDirectory, filename));
    } catch (error) {
        if (error.code !== "ENOENT") {
            console.error("Could not remove profile image:", error);
        }
    }
}

const UserController = {
    // Összes felhasználó lekérése
    async getAll(req, res) {
        try {
            const users = await userModel.getAll();
            res.json(users);
        } catch (error) {
            console.error("Error fetching users:", error);
            res.status(500).json({ error: "Internal Server Error" });
        }
    },

    // Felhasználó lekérése ID alapján
    async getById(req, res) {
        const { id } = req.params;
        try {
            const user = await userModel.getById(id);
            if (user) {
                res.json(user);
            } else {
                res.status(404).json({ error: "Nincs ilyen felhasználó" });
            }
        } catch (error) {
            console.error("Error fetching user:", error);
            res.status(500).json({ error: "Internal Server Error" });
        }
    },

    // Új felhasználó hozzáadása
    async create(req, res) {
        const { email, password, name, phone } = req.body ?? {};
        if (
            typeof email !== "string" ||
            !email.trim() ||
            typeof password !== "string" ||
            !password ||
            typeof name !== "string" ||
            !name.trim()
        ) {
            if (req.file) {
                await removeProfileImage(req.file.filename);
            }
            return res.status(400).json({ error: "Az email, a jelszó és a név megadása kötelező" });
        }

        try {
            const normalizedEmail = email.trim().toLowerCase();
            const hashedPassword = await bcrypt.hash(password, 10);
            const newUser = await userModel.create({
                email: normalizedEmail,
                password: hashedPassword,
                name: name.trim(),
                phone,
                profileimage: req.file?.filename ?? null,
            });
            return res.status(201).json({
                id: newUser.id,
                email: newUser.email,
                name: newUser.name,
                phone: newUser.phone,
                profileimage: newUser.profileimage,
            });
        } catch (error) {
            if (req.file) {
                await removeProfileImage(req.file.filename);
            }
            if (error.code === "ER_DUP_ENTRY") {
                return res.status(400).json({ error: "Ez az email cím már létezik" });
            }
            console.error("Error creating user:", error);
            return res.status(500).json({ error: "Internal Server Error" });
        }
    },

    // Login
    async login(req, res) {
        const { email, password } = req.body ?? {};
        if (typeof email !== "string" || !email.trim() || typeof password !== "string" || !password) {
            return res.status(400).json({ error: "Az email és a jelszó megadása kötelező" });
        }

        try {
            const user = await userModel.getByEmail(email.trim().toLowerCase());
            if (!user) {
                res.status(404).json({ error: "Nincs ilyen felhasználó" });
                return;
            }
            const passwordIsHashed = /^\$2[aby]\$\d{2}\$/.test(user.password);
            const isMatch = passwordIsHashed
                ? await bcrypt.compare(password, user.password)
                : typeof password === "string" && password === user.password;
            if (!isMatch) {
                res.status(401).json({ error: "Hibás jelszó" });
                return;
            }
            if (!passwordIsHashed) {
                const hashedPassword = await bcrypt.hash(password, 10);
                await userModel.updatePassword(user.id, hashedPassword);
            }
            await userModel.updateLastLogin(user.id); // lastlogin frissítése

            const accessToken = jwt.sign(
                { id: user.id, email: user.email, role: user.role },
                process.env.JWT_ACCESS_SECRET,
                { expiresIn: "10m" },
            );
            const refreshToken = jwt.sign(
                { id: user.id, email: user.email, role: user.role },
                process.env.JWT_REFRESH_SECRET,
                { expiresIn: "7d" },
            );

            res.cookie("refreshToken", refreshToken, {
                httpOnly: true, // Csak a szerver férhet hozzá, nem a kliens oldali JavaScript
                secure: false, // Csak HTTPS-en keresztül küldhető
                //  sameSite: 'strict', // CSRF elleni védelem (Cross-Site Request Forgery)
                sameSite: "lax", // A cookie-t a böngésző minden kérésekor elküldi, de a harmadik fél oldalakról érkező kérések esetén nem
                maxAge: 7 * 24 * 60 * 60 * 1000, // 7 nap
            });

            res.cookie("accessToken", accessToken, {
                httpOnly: true,
                secure: false,
                sameSite: "lax",
                maxAge: 10 * 60 * 1000, // 10 perc
            });

            res.json({ message: "Sikeres bejelentkezés" });
        } catch (error) {
            console.error("Error during login:", error);
            res.status(500).json({ error: "Internal Server Error" });
        }
    },

    async refreshToken(req, res) {
        const refreshToken = req.cookies.refreshToken;
        if (!refreshToken) {
            return res.status(401).json({ error: "Nincs frissítő token" }); //401 Unauthorized
        }

        jwt.verify(refreshToken, process.env.JWT_REFRESH_SECRET, (err, user) => {
            if (err) {
                return res.status(401).json({ error: "Érvénytelen frissítő token" }); //401 Unauthorized
            }
            const newAccessToken = jwt.sign(
                { id: user.id, email: user.email, role: user.role },
                process.env.JWT_ACCESS_SECRET,
                { expiresIn: "10m" },
            );

            res.cookie("accessToken", newAccessToken, {
                httpOnly: true,
                secure: false,
                sameSite: "strict",
                maxAge: 10 * 60 * 1000, // 10 perc
            });
            res.json({ message: "Sikeres token frissítés" });
        });
    },
    async logout(req, res) {
        res.clearCookie("refreshToken", {
            httpOnly: true,
            secure: false,
            sameSite: "Strict",
        });
        res.clearCookie("accessToken", {
            httpOnly: true,
            secure: false,
            sameSite: "Strict",
        });
        res.json({ message: "Sikeres kijelentkezés" });
    },

    async test(req, res) {
        res.json({ message: "Test endpoint is working!" });
    },

    //Profil lekérése
    async getProfile(req, res) {
        const userId = req.user.id;
        try {
            const user = await userModel.getById(userId);
            if (user) {
                const { id, email, name, phone, profileimage } = user;
                res.json({ id, email, name, phone, profileimage });
            } else {
                res.status(404).json({ error: "Nincs ilyen felhasználó" });
            }
        } catch (error) {
            console.error("Error fetching user profile:", error);
            res.status(500).json({ error: "Internal Server Error" });
        }
    },

    async updateProfile(req, res) {
        const userId = req.user.id;
        const { name, phone } = req.body ?? {};
        if (typeof name !== "string" || name.trim() === "") {
            if (req.file) {
                await removeProfileImage(req.file.filename);
            }
            return res.status(400).json({ error: "A név mező nem lehet üres" });
        }

        try {
            const currentUser = await userModel.getById(userId);
            if (!currentUser) {
                if (req.file) {
                    await removeProfileImage(req.file.filename);
                }
                return res.status(404).json({ error: "Nincs ilyen felhasználó" });
            }

            const updatedUser = await userModel.updateProfile(userId, {
                name: name.trim(),
                phone: phone ?? currentUser.phone,
                profileimage: req.file?.filename ?? currentUser.profileimage,
            });
            if (!updatedUser) {
                if (req.file) {
                    await removeProfileImage(req.file.filename);
                }
                return res.status(404).json({ error: "Nincs ilyen felhasználó" });
            }

            if (req.file && currentUser.profileimage && currentUser.profileimage !== req.file.filename) {
                await removeProfileImage(currentUser.profileimage);
            }

            return res.status(200).json(updatedUser);
        } catch (error) {
            if (req.file) {
                await removeProfileImage(req.file.filename);
            }
            console.error("Error updating user profile:", error);
            return res.status(500).json({ error: "Internal Server Error" });
        }
    },
};

export default UserController;
