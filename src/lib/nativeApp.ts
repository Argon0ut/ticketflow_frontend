// Earlier builds of the BiletFlow mobile app showed this site in a WebView; since ticketflow_mobile
// PR #2 the app is native. A WebView cannot save blob downloads and has no async clipboard, so when
// the site runs inside one, both go to the host app through the bridge react-native-webview injects.
// Everywhere else these helpers fall back to the normal browser behaviour.
type AppMessage =
  | { type: 'download'; filename: string; mimeType: string; base64: string }
  | { type: 'copy'; text: string }

declare global {
  interface Window {
    ReactNativeWebView?: { postMessage(message: string): void }
  }
}

function postToApp(message: AppMessage) {
  window.ReactNativeWebView?.postMessage(JSON.stringify(message))
}

function readBase64(blob: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    // A data URL: "data:<type>;base64,<data>".
    reader.onload = () => resolve(String(reader.result).split(',', 2)[1] ?? '')
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(blob)
  })
}

/** Hands a file to the app, which shares it or saves it to a folder. Returns false outside the app. */
export async function saveInApp(blob: Blob, filename: string) {
  if (!window.ReactNativeWebView) return false
  const base64 = await readBase64(blob)
  postToApp({ type: 'download', filename, mimeType: blob.type || 'application/octet-stream', base64 })
  return true
}

export async function copyText(text: string) {
  if (window.ReactNativeWebView) postToApp({ type: 'copy', text })
  else await navigator.clipboard.writeText(text)
}
