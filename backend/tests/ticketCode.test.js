const { generateTicketCode, verifyTicketCode } = require("../src/utils/ticketCode");

describe("Códigos de entrada firmados con HMAC (unitarias)", () => {
    const originalSecret = process.env.QR_SECRET;

    beforeEach(() => {
        process.env.QR_SECRET = "test_qr_secret_unit";
    });

    afterAll(() => {
        process.env.QR_SECRET = originalSecret;
    });

    it("genera códigos con el formato EH.<id>.<firma> y únicos", () => {
        const a = generateTicketCode();
        const b = generateTicketCode();

        expect(a).toMatch(/^EH\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/);
        expect(a).not.toBe(b);
    });

    it("acepta un código emitido por el servidor", () => {
        expect(verifyTicketCode(generateTicketCode())).toBe(true);
    });

    it("rechaza un código con la firma o el id alterados", () => {
        const [prefix, id, signature] = generateTicketCode().split(".");
        const tamperedSignature = signature.slice(0, -1) + (signature.endsWith("A") ? "B" : "A");
        const tamperedId = id.slice(0, -1) + (id.endsWith("A") ? "B" : "A");

        expect(verifyTicketCode(`${prefix}.${id}.${tamperedSignature}`)).toBe(false);
        expect(verifyTicketCode(`${prefix}.${tamperedId}.${signature}`)).toBe(false);
    });

    it("rechaza códigos firmados con otro secreto", () => {
        const code = generateTicketCode();
        process.env.QR_SECRET = "otro_secreto";
        expect(verifyTicketCode(code)).toBe(false);
    });

    it("rechaza formatos inválidos sin lanzar errores", () => {
        expect(verifyTicketCode("EH.solo-dos")).toBe(false);
        expect(verifyTicketCode("XX.a.b")).toBe(false);
        expect(verifyTicketCode("")).toBe(false);
        expect(verifyTicketCode(null)).toBe(false);
        expect(verifyTicketCode({ code: "EH.a.b" })).toBe(false);
    });

    it("falla de forma explícita si QR_SECRET no está configurado", () => {
        delete process.env.QR_SECRET;
        expect(() => generateTicketCode()).toThrow(/QR_SECRET/);
    });
});
