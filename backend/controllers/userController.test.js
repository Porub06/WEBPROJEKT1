import { beforeEach, expect, jest, test } from "@jest/globals";
import { mkdir, readFile, rm, unlink, writeFile } from "node:fs/promises";
import path from "node:path";

const userModelMock = {
    create: jest.fn(),
    getByEmail: jest.fn(),
    getById: jest.fn(),
    updateLastLogin: jest.fn(),
    updatePassword: jest.fn(),
    updateProfile: jest.fn(),
};

const bcryptMock = {
    compare: jest.fn(),
    hash: jest.fn(),
};

const jwtMock = {
    sign: jest.fn(),
};

jest.unstable_mockModule("../models/userModel.js", () => ({
    default: userModelMock,
}));
jest.unstable_mockModule("bcrypt", () => ({
    default: bcryptMock,
}));
jest.unstable_mockModule("jsonwebtoken", () => ({
    default: jwtMock,
}));

const { default: UserController } = await import("./userController.js");
const { profileImageDirectory } = await import("../middleware/uploadProfileImage.js");

const createResponse = () => {
    const res = {
        cookie: jest.fn(),
        json: jest.fn(),
        status: jest.fn(),
    };
    res.status.mockReturnValue(res);
    return res;
};

beforeEach(() => {
    jest.clearAllMocks();
    userModelMock.updateLastLogin.mockResolvedValue(true);
    userModelMock.updatePassword.mockResolvedValue(true);
    bcryptMock.hash.mockResolvedValue("$2b$10$upgraded");
    jwtMock.sign.mockReturnValue("signed-token");
});

test("upgrades a legacy plaintext password after successful login", async () => {
    userModelMock.getByEmail.mockResolvedValue({
        id: 8,
        email: "legacy@example.com",
        password: "legacy-password",
    });
    const res = createResponse();

    await UserController.login(
        { body: { email: " LEGACY@example.com ", password: "legacy-password" } },
        res,
    );

    expect(userModelMock.getByEmail).toHaveBeenCalledWith("legacy@example.com");
    expect(userModelMock.updatePassword).toHaveBeenCalledWith(8, "$2b$10$upgraded");
    expect(userModelMock.updateLastLogin).toHaveBeenCalledWith(8);
    expect(res.json).toHaveBeenCalledWith({ message: "Sikeres bejelentkezés" });
});

test("normalizes registration email and never returns the password hash", async () => {
    userModelMock.create.mockImplementation(async (user) => ({ id: 14, ...user }));
    const res = createResponse();

    await UserController.create(
        {
            body: {
                email: "  NEW.USER@EXAMPLE.COM ",
                password: "safe-password",
                name: " New User ",
                phone: "123",
            },
            file: { filename: "avatar.png" },
        },
        res,
    );

    expect(userModelMock.create).toHaveBeenCalledWith({
        email: "new.user@example.com",
        password: "$2b$10$upgraded",
        name: "New User",
        phone: "123",
        profileimage: "avatar.png",
    });
    expect(res.status).toHaveBeenCalledWith(201);
    expect(res.json).toHaveBeenCalledWith({
        id: 14,
        email: "new.user@example.com",
        name: "New User",
        phone: "123",
        profileimage: "avatar.png",
    });
});

test("uses bcrypt for hashed passwords and rejects mismatches before token creation", async () => {
    userModelMock.getByEmail.mockResolvedValue({
        id: 9,
        email: "user@example.com",
        password: "$2b$10$stored-hash",
    });
    bcryptMock.compare.mockResolvedValue(false);
    const res = createResponse();

    await UserController.login(
        { body: { email: "user@example.com", password: "wrong-password" } },
        res,
    );

    expect(bcryptMock.compare).toHaveBeenCalledWith("wrong-password", "$2b$10$stored-hash");
    expect(userModelMock.updatePassword).not.toHaveBeenCalled();
    expect(jwtMock.sign).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith({ error: "Hibás jelszó" });
});

test("returns only public fields when fetching the authenticated profile", async () => {
    userModelMock.getById.mockResolvedValue({
        id: 11,
        email: "user@example.com",
        name: "Test User",
        phone: "123",
        profileimage: "avatar.png",
        password: "private-hash",
    });
    const res = createResponse();

    await UserController.getProfile({ user: { id: 11 } }, res);

    expect(res.json).toHaveBeenCalledWith({
        id: 11,
        email: "user@example.com",
        name: "Test User",
        phone: "123",
        profileimage: "avatar.png",
    });
});

test("updates profile fields and returns user data without the password hash", async () => {
    userModelMock.getById.mockResolvedValue({
        id: 12,
        email: "user@example.com",
        password: "private-hash",
        name: "Old name",
        phone: "111",
        profileimage: "old.png",
    });
    const updatedUser = {
        id: 12,
        email: "user@example.com",
        name: "New name",
        phone: "222",
        profileimage: "old.png",
    };
    userModelMock.updateProfile.mockResolvedValue(updatedUser);
    const res = createResponse();

    await UserController.updateProfile(
        { user: { id: 12 }, body: { name: "  New name  ", phone: "222" } },
        res,
    );

    expect(userModelMock.updateProfile).toHaveBeenCalledWith(12, {
        name: "New name",
        phone: "222",
        profileimage: "old.png",
    });
    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith(updatedUser);
    expect(res.json.mock.calls[0][0]).not.toHaveProperty("password");
});

test("rejects a blank profile name", async () => {
    const res = createResponse();

    await UserController.updateProfile(
        { user: { id: 12 }, body: { name: "   ", phone: "222" } },
        res,
    );

    expect(userModelMock.getById).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith({ error: "A név mező nem lehet üres" });
});

test("removes a newly uploaded image when the profile name is invalid", async () => {
    const uploadedImage = `profile-invalid-${Date.now()}.png`;
    const uploadedImagePath = path.join(profileImageDirectory, uploadedImage);
    await mkdir(profileImageDirectory, { recursive: true });
    await writeFile(uploadedImagePath, "new image");
    const res = createResponse();

    try {
        await UserController.updateProfile(
            {
                user: { id: 12 },
                body: { name: " " },
                file: { filename: uploadedImage },
            },
            res,
        );

        await expect(readFile(uploadedImagePath)).rejects.toMatchObject({ code: "ENOENT" });
        expect(res.status).toHaveBeenCalledWith(400);
    } finally {
        try {
            await unlink(uploadedImagePath);
        } catch (error) {
            if (error.code !== "ENOENT") {
                throw error;
            }
        }
    }
});

test("returns 404 when the profile update does not find a user", async () => {
    userModelMock.getById.mockResolvedValue({
        id: 12,
        name: "Old name",
        phone: "111",
        profileimage: null,
    });
    userModelMock.updateProfile.mockResolvedValue(null);
    const res = createResponse();

    await UserController.updateProfile(
        { user: { id: 12 }, body: { name: "New name" } },
        res,
    );

    expect(res.status).toHaveBeenCalledWith(404);
    expect(res.json).toHaveBeenCalledWith({ error: "Nincs ilyen felhasználó" });
});

test("removes the old image after a successful replacement", async () => {
    const previousImage = `profile-test-${Date.now()}.png`;
    const previousImagePath = path.join(profileImageDirectory, previousImage);
    await mkdir(profileImageDirectory, { recursive: true });
    await writeFile(previousImagePath, "old image");

    userModelMock.getById.mockResolvedValue({
        id: 12,
        name: "Old name",
        phone: "111",
        profileimage: previousImage,
    });
    userModelMock.updateProfile.mockResolvedValue({
        id: 12,
        email: "user@example.com",
        name: "New name",
        phone: "111",
        profileimage: "new-image.png",
    });
    const res = createResponse();

    try {
        await UserController.updateProfile(
            {
                user: { id: 12 },
                body: { name: "New name" },
                file: { filename: "new-image.png" },
            },
            res,
        );

        await expect(readFile(previousImagePath)).rejects.toMatchObject({ code: "ENOENT" });
        expect(res.status).toHaveBeenCalledWith(200);
    } finally {
        try {
            await unlink(previousImagePath);
        } catch (error) {
            if (error.code !== "ENOENT") {
                throw error;
            }
        }
    }
});

test("keeps a successful update when removing the previous image fails", async () => {
    const previousImage = `profile-test-dir-${Date.now()}`;
    const previousImagePath = path.join(profileImageDirectory, previousImage);
    await mkdir(previousImagePath, { recursive: true });

    userModelMock.getById.mockResolvedValue({
        id: 12,
        name: "Old name",
        phone: "111",
        profileimage: previousImage,
    });
    userModelMock.updateProfile.mockResolvedValue({
        id: 12,
        email: "user@example.com",
        name: "New name",
        phone: "111",
        profileimage: "new-image.png",
    });
    const res = createResponse();

    try {
        await UserController.updateProfile(
            {
                user: { id: 12 },
                body: { name: "New name" },
                file: { filename: "new-image.png" },
            },
            res,
        );

        expect(res.status).toHaveBeenCalledWith(200);
        expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ profileimage: "new-image.png" }));
    } finally {
        await rm(previousImagePath, { recursive: true, force: true });
    }
});
