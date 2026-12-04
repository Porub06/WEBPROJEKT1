import bcrypt from "bcrypt";
import pool from "../config/db.js";
import userModel from "../models/userModel.js";

async function readHidden(prompt) {
    const input = process.stdin;
    if (!input.isTTY || typeof input.setRawMode !== "function") {
        throw new Error("Ezt a parancsot interaktív terminálból futtasd.");
    }

    process.stdout.write(prompt);
    input.setEncoding("utf8");
    input.setRawMode(true);
    input.resume();

    return new Promise((resolve, reject) => {
        let value = "";

        const cleanup = () => {
            input.off("data", onData);
            input.setRawMode(false);
            input.pause();
            process.stdout.write("\n");
        };

        const onData = (chunk) => {
            for (const character of chunk) {
                if (character === "\u0003") {
                    cleanup();
                    reject(new Error("Megszakítva."));
                    return;
                }
                if (character === "\r" || character === "\n") {
                    cleanup();
                    resolve(value);
                    return;
                }
                if (character === "\u0008" || character === "\u007f") {
                    const characters = Array.from(value);
                    if (characters.length > 0) {
                        characters.pop();
                        value = characters.join("");
                        process.stdout.write("\b \b");
                    }
                    continue;
                }
                if (character >= " ") {
                    value += character;
                    process.stdout.write("*");
                }
            }
        };

        input.on("data", onData);
    });
}

async function resetPassword() {
    const email = process.argv[2]?.trim();
    if (!email) {
        throw new Error("Használat: npm run reset-password -- <email>");
    }

    const user = await userModel.getByEmail(email);
    if (!user) {
        throw new Error("Nincs ilyen email című felhasználó.");
    }

    const password = await readHidden("Új jelszó: ");
    const confirmation = await readHidden("Új jelszó újra: ");
    if (password.length === 0 || password !== confirmation) {
        throw new Error("A jelszó üres vagy a két érték nem egyezik.");
    }
    if (Buffer.byteLength(password, "utf8") > 72) {
        throw new Error("A jelszó legfeljebb 72 bájt lehet.");
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    await userModel.updatePassword(user.id, hashedPassword);
    console.log("A jelszó sikeresen frissítve.");
}

try {
    await resetPassword();
} catch (error) {
    console.error(error.message);
    process.exitCode = 1;
} finally {
    await pool.end();
}
