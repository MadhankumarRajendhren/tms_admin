/**
 * cloudinary.js — Cloudinary unsigned upload helpers
 * ────────────────────────────────────────────────────
 * Uses the unsigned upload preset "tms_uploads".
 * Replace YOUR_CLOUD_NAME with your Cloudinary cloud name.
 * (Cloudinary Dashboard → top-left account menu → Cloud name)
 */

// ─── 🔧 PASTE YOUR CLOUD NAME HERE ───────────────────────────────────────────
const CLOUD_NAME   = 'ibnmhkkj';
// ─────────────────────────────────────────────────────────────────────────────
const UPLOAD_PRESET = 'tms_uploads';
const UPLOAD_URL    = `https://api.cloudinary.com/v1_1/${ibnmhkkj}/image/upload`;

/**
 * Upload a single File object to Cloudinary.
 * @param {File} file
 * @param {function} onProgress  — called with 0-100 integer
 * @returns {Promise<string>}    — secure_url
 */
export async function uploadToCloudinary(file, onProgress = () => {}) {
  return new Promise((resolve, reject) => {
    const fd = new FormData();
    fd.append('file', file);
    fd.append('upload_preset', UPLOAD_PRESET);
    fd.append('folder', 'tms_projects');

    const xhr = new XMLHttpRequest();
    xhr.open('POST', UPLOAD_URL);

    xhr.upload.addEventListener('progress', (e) => {
      if (e.lengthComputable) onProgress(Math.round((e.loaded / e.total) * 100));
    });

    xhr.addEventListener('load', () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        const res = JSON.parse(xhr.responseText);
        resolve(res.secure_url);
      } else {
        reject(new Error(`Cloudinary upload failed: ${xhr.statusText}`));
      }
    });

    xhr.addEventListener('error', () => reject(new Error('Network error during upload')));
    xhr.send(fd);
  });
}

/**
 * Upload multiple files with aggregate progress tracking.
 * @param {FileList|File[]} files
 * @param {function} onProgress  — called with overall 0-100 integer
 * @param {function} onFileComplete — called with (index, url) as each finishes
 * @returns {Promise<string[]>}  — array of secure_urls
 */
export async function uploadMultiple(files, onProgress = () => {}, onFileComplete = () => {}) {
  const arr = Array.from(files);
  const urls = [];
  const progresses = new Array(arr.length).fill(0);

  const updateOverall = () => {
    const overall = Math.round(progresses.reduce((a, b) => a + b, 0) / arr.length);
    onProgress(overall);
  };

  for (let i = 0; i < arr.length; i++) {
    const url = await uploadToCloudinary(arr[i], (p) => {
      progresses[i] = p;
      updateOverall();
    });
    urls.push(url);
    onFileComplete(i, url);
  }

  return urls;
}
