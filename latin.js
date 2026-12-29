// Only access the requested face, and only after an explicit grant.
export async function localCalibri(request = false) {
  if (!window.queryLocalFonts) return null;
  try {
    if (!request) {
      const permission = await navigator.permissions.query({
        name: "local-fonts",
      });
      if (permission.state !== "granted") return null;
    }
    const faces = await window.queryLocalFonts({
      postscriptNames: ["Calibri", "Calibri-Bold"],
    });
    const normal = faces.find((f) => f.postscriptName === "Calibri");
    const bold = faces.find((f) => f.postscriptName === "Calibri-Bold");
    if (!normal || !bold) return null;
    return { normal: await normal.blob(), bold: await bold.blob() };
  } catch {
    return null;
  }
}
