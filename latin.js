// Only access the requested face, and only after an explicit grant.
export async function localCalibri(request = false) {
  if (!window.queryLocalFonts) return null;
  try {
    if (!request) {
      const permission = await navigator.permissions.query({ name: "local-fonts" });
      if (permission.state !== "granted") return null;
    }
    const [face] = await window.queryLocalFonts({ postscriptNames: ["Calibri"] });
    if (face?.postscriptName !== "Calibri") return null;
    return await face.blob();
  } catch {
    return null;
  }
}
