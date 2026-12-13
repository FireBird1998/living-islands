export function readPad() {
  try {
    return Array.from(navigator.getGamepads?.() ?? []).find(
      (p) => p?.connected,
    );
  } catch (error) {
    if (error instanceof DOMException && error.name === "SecurityError")
      return null;
    throw error;
  }
}
