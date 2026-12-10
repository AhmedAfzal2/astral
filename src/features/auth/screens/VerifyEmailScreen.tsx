import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { resendSignUpCode, validateCode, verifySignUpCode } from "@/shared/auth";
import { AuthScreen, Button, FormMessage, TextField } from "../components";
import { useCooldown } from "../hooks/useCooldown";

const RESEND_WAIT_SECONDS = 60;

export function VerifyEmailScreen() {
  const { email = "" } = useLocalSearchParams<{ email?: string }>();
  const [code, setCode] = useState("");
  const [codeError, setCodeError] = useState<string | null>(null);
  const [message, setMessage] = useState<{ text: string; kind: "error" | "info" } | null>(null);
  const [busy, setBusy] = useState(false);
  const cooldown = useCooldown(RESEND_WAIT_SECONDS);

  const submit = async () => {
    const found = validateCode(code);
    setCodeError(found);
    setMessage(null);
    if (found) return;
    setBusy(true);
    const result = await verifySignUpCode(email, code);
    setBusy(false);
    // On success the user is signed in and the community layout moves them on.
    if (!result.ok) setMessage({ text: result.message, kind: "error" });
  };

  const resend = async () => {
    setMessage(null);
    const result = await resendSignUpCode(email);
    if (result.ok) {
      cooldown.restart();
      setMessage({ text: "We sent you a new code.", kind: "info" });
    } else {
      setMessage({ text: result.message, kind: "error" });
    }
  };

  if (!email) {
    return (
      <AuthScreen title="Confirm your email" subtitle="Start again from the sign-up screen.">
        <Button title="Go to sign up" onPress={() => router.replace("/community/sign-up")} />
      </AuthScreen>
    );
  }

  return (
    <AuthScreen title="Confirm your email" subtitle={`Enter the code we sent to ${email}. Check your spam folder if it isn't there.`}>
      <TextField
        label="Code"
        value={code}
        onChangeText={setCode}
        error={codeError}
        keyboardType="number-pad"
        autoComplete="one-time-code"
        textContentType="oneTimeCode"
        maxLength={12}
        onSubmitEditing={submit}
      />
      <FormMessage message={message?.text ?? null} kind={message?.kind} />
      <Button title="Confirm" onPress={submit} busy={busy} />
      <Button
        title={cooldown.remaining > 0 ? `Send a new code in ${cooldown.remaining} s` : "Send a new code"}
        variant="link"
        disabled={cooldown.remaining > 0}
        onPress={resend}
      />
    </AuthScreen>
  );
}
