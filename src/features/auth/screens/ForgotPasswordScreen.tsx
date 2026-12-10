import { useState } from "react";
import { requestPasswordReset, validateCode, validateEmail, verifyResetCode } from "@/shared/auth";
import { AuthScreen, Button, FormMessage, TextField } from "../components";
import { useCooldown } from "../hooks/useCooldown";

const RESEND_WAIT_SECONDS = 60;

/** Two steps on one screen: ask for a reset code, then enter it. */
export function ForgotPasswordScreen() {
  const [step, setStep] = useState<"email" | "code">("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [message, setMessage] = useState<{ text: string; kind: "error" | "info" } | null>(null);
  const [busy, setBusy] = useState(false);
  const cooldown = useCooldown(RESEND_WAIT_SECONDS, false);

  const sendCode = async () => {
    const found = validateEmail(email);
    setFieldError(found);
    setMessage(null);
    if (found) return;
    setBusy(true);
    const result = await requestPasswordReset(email);
    setBusy(false);
    if (!result.ok) {
      setMessage({ text: result.message, kind: "error" });
      return;
    }
    cooldown.restart();
    setStep("code");
    setMessage({ text: "If an account exists for this email, we sent it a code.", kind: "info" });
  };

  const submitCode = async () => {
    const found = validateCode(code);
    setFieldError(found);
    setMessage(null);
    if (found) return;
    setBusy(true);
    const result = await verifyResetCode(email, code);
    setBusy(false);
    // On success the community layout opens the "new password" screen.
    if (!result.ok) setMessage({ text: result.message, kind: "error" });
  };

  if (step === "email") {
    return (
      <AuthScreen title="Reset your password" subtitle="Enter your email and we'll send you a code.">
        <TextField
          label="Email"
          value={email}
          onChangeText={setEmail}
          error={fieldError}
          autoCapitalize="none"
          autoComplete="email"
          keyboardType="email-address"
          textContentType="emailAddress"
          onSubmitEditing={sendCode}
        />
        <FormMessage message={message?.text ?? null} kind={message?.kind} />
        <Button title="Send code" onPress={sendCode} busy={busy} />
      </AuthScreen>
    );
  }

  return (
    <AuthScreen title="Enter the code" subtitle={`Check ${email}, including the spam folder.`}>
      <TextField
        label="Code"
        value={code}
        onChangeText={setCode}
        error={fieldError}
        keyboardType="number-pad"
        autoComplete="one-time-code"
        textContentType="oneTimeCode"
        maxLength={12}
        onSubmitEditing={submitCode}
      />
      <FormMessage message={message?.text ?? null} kind={message?.kind} />
      <Button title="Continue" onPress={submitCode} busy={busy} />
      <Button
        title={cooldown.remaining > 0 ? `Send a new code in ${cooldown.remaining} s` : "Send a new code"}
        variant="link"
        disabled={cooldown.remaining > 0 || busy}
        onPress={sendCode}
      />
      <Button
        title="Use a different email"
        variant="link"
        onPress={() => {
          setStep("email");
          setCode("");
          setMessage(null);
        }}
      />
    </AuthScreen>
  );
}
