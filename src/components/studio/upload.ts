"use client";
export type Kind = "poster" | "backdrop" | "logo" | "thumbnail" | "trailer" | "video" | "subtitle";

/** Streams a file to /api/admin/upload with progress. Resolves to the stored URL. */
export function uploadFile(file: File, kind: Kind, onProgress?: (p: number) => void): Promise<string> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", `/api/admin/upload?kind=${kind}&name=${encodeURIComponent(file.name)}`);
    xhr.setRequestHeader("content-type", file.type || (file.name.endsWith(".vtt") ? "text/vtt" : "application/octet-stream"));
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress?.(e.loaded / e.total);
    xhr.onload = () => {
      try {
        const j = JSON.parse(xhr.responseText);
        if (xhr.status >= 200 && xhr.status < 300 && j.url) resolve(j.url);
        else reject(new Error(j.error ?? `Upload failed (${xhr.status})`));
      } catch {
        reject(new Error(`Upload failed (${xhr.status})`));
      }
    };
    xhr.onerror = () => reject(new Error("Network error while uploading"));
    xhr.send(file);
  });
}

/** Reads a video's length in seconds in the browser, before upload. */
export function videoDuration(file: File): Promise<number> {
  return new Promise((resolve) => {
    const v = document.createElement("video");
    v.preload = "metadata";
    v.onloadedmetadata = () => {
      URL.revokeObjectURL(v.src);
      resolve(Math.round(v.duration) || 90);
    };
    v.onerror = () => resolve(90);
    v.src = URL.createObjectURL(file);
  });
}
