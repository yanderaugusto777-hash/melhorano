import { describe, expect, it } from "vitest";
import { validatePasswordSetup } from "@/services/auth.service";

describe("Definição de senha (convite e recuperação)", () => {
  it("aceita senha válida quando a confirmação coincide", () => {
    expect(validatePasswordSetup("SenhaForte123", "SenhaForte123")).toBeNull();
  });

  it("rejeita senha com menos de 6 caracteres", () => {
    expect(validatePasswordSetup("12345", "12345")).toBe("A senha deve ter pelo menos 6 caracteres.");
  });

  it("rejeita quando a confirmação não coincide com a senha", () => {
    expect(validatePasswordSetup("SenhaForte123", "OutraSenha123")).toBe("As senhas não coincidem.");
  });
});
