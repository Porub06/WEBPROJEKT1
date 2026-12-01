import { expect, jest, test } from "@jest/globals";
import { beforeEach } from "@jest/globals";

const termekModelMock = {
    getAll: jest.fn(),
    getById: jest.fn(),
    create: jest.fn(),
};

jest.unstable_mockModule("../models/termekModel.js", () => ({
    default: termekModelMock,
}));

const { default: TermekController } = await import("./termekController.js");

const createResponse = () => {
    const res = {
        status: jest.fn(),
        json: jest.fn(),
    };

    res.status.mockReturnValue(res);
    res.json.mockReturnValue(res);
    return res;
};

beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(console, "error").mockImplementation(() => {});
});

test("Sample test case", async () => {
    const products = [{ id: 1, nev: "Keyboard" }];
    termekModelMock.getAll.mockResolvedValue(products);
    const res = createResponse();

    const result = await TermekController.getAll({ params: {} }, res);
    expect(result).toBeUndefined();

    expect(termekModelMock.getAll).toHaveBeenCalledTimes(1);
    expect(res.json).toHaveBeenCalledWith(products);
    expect(res.status).not.toHaveBeenCalled();
});

test("getAll error", async () => {
    termekModelMock.getAll.mockRejectedValue(new Error("Database error"));
    const res = createResponse();

    await TermekController.getAll({ params: {} }, res);

    expect(termekModelMock.getAll).toHaveBeenCalledTimes(1);
    expect(res.status).toHaveBeenCalledWith(500);
    expect(res.json).toHaveBeenCalledWith({ error: "Hiba történt a termékek lekérése során." });
});

test("getById error", async () => {
    termekModelMock.getById.mockRejectedValue(new Error("Database error"));
    const res = createResponse();

    await TermekController.getById({ params: { id: 1 } }, res);

    expect(termekModelMock.getById).toHaveBeenCalledTimes(1);
    expect(res.status).toHaveBeenCalledWith(500);
    expect(res.json).toHaveBeenCalledWith({ error: "Hiba történt a termék lekérése során." });
});

test("create error", async () => {
    termekModelMock.create.mockRejectedValue(new Error("Database error"));
    const res = createResponse();

    await TermekController.create({ body: { nev: "Keyboard", ar: 100, keszlet: 10 } }, res);

    expect(termekModelMock.create).toHaveBeenCalledTimes(1);
    expect(res.status).toHaveBeenCalledWith(500);
    expect(res.json).toHaveBeenCalledWith({ error: "Hiba történt a termék létrehozása során." });
});
