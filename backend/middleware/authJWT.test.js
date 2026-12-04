import { beforeEach, expect, jest, test } from "@jest/globals";

const jwtMock = {
    verify: jest.fn(),
};

jest.unstable_mockModule("jsonwebtoken", () => ({
    default: jwtMock,
}));

const { authenticateToken } = await import("./authJWT.js");

const createResponse = () => {
    const res = {
        json: jest.fn(),
        status: jest.fn(),
    };
    res.status.mockReturnValue(res);
    return res;
};

beforeEach(() => {
    jest.clearAllMocks();
});

test("returns 401 when the access token is missing", () => {
    const res = createResponse();

    authenticateToken({ cookies: {} }, res, jest.fn());

    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith({ error: "Nincs hozzáférési token" });
    expect(jwtMock.verify).not.toHaveBeenCalled();
});

test("returns 401 for an invalid access token so the client can refresh it", () => {
    jwtMock.verify.mockImplementation((token, secret, callback) => callback(new Error("expired")));
    const res = createResponse();
    const next = jest.fn();

    authenticateToken({ cookies: { accessToken: "expired-token" } }, res, next);

    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith({ error: "Érvénytelen token" });
    expect(next).not.toHaveBeenCalled();
});

test("attaches the verified user and continues the request", () => {
    const user = { id: 7, email: "user@example.com" };
    jwtMock.verify.mockImplementation((token, secret, callback) => callback(null, user));
    const req = { cookies: { accessToken: "valid-token" } };
    const next = jest.fn();

    authenticateToken(req, createResponse(), next);

    expect(req.user).toBe(user);
    expect(next).toHaveBeenCalledTimes(1);
});
