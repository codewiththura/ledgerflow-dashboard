/**
 * Normalizes Firestore, network, and timeout errors into clear,
 * user-friendly messages without leaking stack traces.
 */

export interface FormattedFirestoreError {
  title: string;
  message: string;
  isRetryable: boolean;
}

interface ErrorWithCode {
  code?: unknown;
  message?: unknown;
}

function getErrorCode(error: unknown): string {
  if (error && typeof error === "object" && "code" in error) {
    const code = (error as ErrorWithCode).code;
    if (typeof code === "string") return code.toLowerCase();
  }
  return "";
}

function getErrorMessage(error: unknown): string {
  if (typeof error === "string") return error;
  if (error && typeof error === "object" && "message" in error) {
    const message = (error as ErrorWithCode).message;
    if (typeof message === "string") return message;
  }
  return "";
}

export function formatFirestoreError(
  error: unknown,
  context: string = "data",
  isOnline?: boolean
): FormattedFirestoreError {
  const online =
    isOnline !== undefined
      ? isOnline
      : typeof navigator !== "undefined"
        ? navigator.onLine
        : true;

  if (!online) {
    return {
      title: "You're offline",
      message: `Unable to load ${context} while offline. Please check your internet connection and try again.`,
      isRetryable: true,
    };
  }

  const code = getErrorCode(error);
  const rawMessage = getErrorMessage(error);
  const lowerMsg = rawMessage.toLowerCase();

  if (
    code === "deadline-exceeded" ||
    lowerMsg.includes("timeout") ||
    lowerMsg.includes("timed out")
  ) {
    return {
      title: "Request timed out",
      message: `Loading ${context} took too long. Please check your connection and try again.`,
      isRetryable: true,
    };
  }

  if (
    code === "unavailable" ||
    lowerMsg.includes("network") ||
    lowerMsg.includes("failed to fetch") ||
    lowerMsg.includes("client is offline")
  ) {
    return {
      title: "Connection unavailable",
      message: `Unable to reach the database to load ${context}. Please try again shortly.`,
      isRetryable: true,
    };
  }

  if (code === "permission-denied") {
    return {
      title: "Access denied",
      message: `You don't have permission to access ${context}. Please contact an administrator.`,
      isRetryable: false,
    };
  }

  if (code === "unauthenticated") {
    return {
      title: "Session expired",
      message: "Please sign in again to continue.",
      isRetryable: false,
    };
  }

  if (code === "failed-precondition") {
    return {
      title: "Database setup required",
      message: `A required database index or configuration is missing for ${context}. Please contact an administrator.`,
      isRetryable: false,
    };
  }

  if (code === "resource-exhausted") {
    return {
      title: "Service busy",
      message: `Too many requests while loading ${context}. Please wait a moment and try again.`,
      isRetryable: true,
    };
  }

  return {
    title: `Failed to load ${context}`,
    message:
      rawMessage.trim() ||
      `An unexpected error occurred while loading ${context}. Please try again.`,
    isRetryable: true,
  };
}
