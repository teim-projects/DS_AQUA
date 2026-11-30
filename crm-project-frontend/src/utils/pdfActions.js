import Swal from "sweetalert2";

function resolveAuthToken() {
  return (
    localStorage.getItem("access") ||
    localStorage.getItem("access_token") ||
    localStorage.getItem("token") ||
    localStorage.getItem("authToken") ||
    ""
  );
}

function showPdfLoadingModal(title, accentColor = "#0284c7") {
  Swal.fire({
    title,
    html: `
      <div style="display: flex; flex-direction: column; align-items: center; justify-content: center; padding: 12px 0;">
        <div style="width: 44px; height: 44px; border: 4px solid #e2e8f0; border-top: 4px solid ${accentColor}; border-radius: 50%; animation: spinPdfModal 0.9s linear infinite; margin-bottom: 12px;"></div>
        <p style="font-size: 13px; color: #475569; margin: 0; font-weight: 500;">Please wait while the document is being prepared...</p>
      </div>
      <style>
        @keyframes spinPdfModal { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }
      </style>
    `,
    showConfirmButton: false,
    allowOutsideClick: false,
    allowEscapeKey: false,
  });
}

/**
 * Fetch and open a PDF in a new browser tab (disposition=inline).
 */
export async function openPdfDocument({
  url,
  loadingTitle = "Preparing PDF...",
  errorText = "Failed to render PDF.",
}) {
  showPdfLoadingModal(loadingTitle, "#0284c7");
  try {
    const token = resolveAuthToken();
    const response = await fetch(url, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);

    const blob = await response.blob();
    const contentType = response.headers.get("content-type") || "";
    const fileType = contentType.includes("pdf") ? "application/pdf" : "text/html";
    const fileURL = URL.createObjectURL(new Blob([blob], { type: fileType }));

    Swal.close();
    const newWin = window.open(fileURL, "_blank");
    if (!newWin || newWin.closed || typeof newWin.closed === "undefined") {
      const link = document.createElement("a");
      link.href = fileURL;
      link.target = "_blank";
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    }
  } catch (err) {
    console.error("Open PDF error:", err);
    Swal.fire({
      icon: "error",
      title: "Error",
      text: errorText,
    });
  }
}

/**
 * Fetch and trigger file download for a PDF (disposition=attachment).
 */
export async function downloadPdfDocument({
  url,
  filename = "document.pdf",
  loadingTitle = "Downloading PDF...",
  errorText = "Failed to download PDF.",
}) {
  showPdfLoadingModal(loadingTitle, "#16a34a");
  try {
    const token = resolveAuthToken();
    const response = await fetch(url, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);

    const blob = await response.blob();
    const fileURL = URL.createObjectURL(new Blob([blob], { type: "application/pdf" }));
    const link = document.createElement("a");
    link.href = fileURL;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(fileURL);

    Swal.close();
  } catch (err) {
    console.error("Download PDF error:", err);
    Swal.fire({
      icon: "error",
      title: "Download Failed",
      text: err.message || errorText,
    });
  }
}
