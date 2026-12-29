"use strict";
const { randomUUID } = require("node:crypto");
const key = "orderdesk_smb_ablage";

function ordner(value = "", zentral = false) {
  if (typeof value !== "string")
    throw Error("SMB: Ungültige Verzeichnisangabe.");
  let pfad = value.trim().replace(/\\/g, "/");
  if (!pfad) return "";
  if (zentral && !pfad.startsWith("//")) pfad = pfad.replace(/^\//, "");
  pfad = pfad.replace(/\/+/g, "/").replace(/\/$/, "");
  if (
    !pfad ||
    pfad.length > 500 ||
    pfad
      .split("/")
      .some(
        (x) =>
          !x ||
          x.length > 120 ||
          x !== x.trim() ||
          x.endsWith(".") ||
          x === "-" ||
          /[:*?"<>|\x00-\x1f]|\s{2}/.test(x),
      )
  )
    throw Error(
      "SMB: Nur relative Ordner unterhalb der Basis angeben, z. B. Belege/Ausgangspost. Keine Laufwerke, Sonderzeichen oder Punktsegmente.",
    );
  return pfad;
}
function ziel(lokal, zentral) {
  const name = ordner(lokal),
    basis = ordner(zentral, true);
  if (basis && basis !== name)
    throw Error(
      "SMB: Ablage gesperrt. orderDesk: „" +
        (name || "nicht festgelegt") +
        "“, saltcorn-smb-ablage: „" +
        basis +
        "“. Unter Einrichtung → SMB-Ablage denselben Ordner bestätigen oder das zentrale Ablageverzeichnis nach Abstimmung leeren.",
    );
  return { name, prefix: basis ? "" : name };
}
async function status(state, modul, lokal) {
  if (lokal === undefined) lokal = (await state.getConfig(key)) ?? "";
  const cfg = state.plugin_cfgs?.[modul];
  const zentral = cfg?.ablage ?? "";
  try {
    if (modul && !cfg)
      throw Error(
        "SMB: Konfiguration des Grundmoduls nicht lesbar. Modul neu laden.",
      );
    return { lokal, zentral, ...ziel(lokal, zentral) };
  } catch (err) {
    return { lokal, zentral, fehler: err.message };
  }
}
function pruefen(info) {
  if (info.fehler) throw Error(info.fehler);
  return info;
}
async function speichern(state, modul, wert) {
  const { name } = pruefen(await status(state, modul, wert));
  await state.setConfig(key, name);
}
async function test(api, info) {
  const { prefix } = pruefen(info);
  if (!prefix) return (await api.test())?.ok === true;
  if (typeof api.get !== "function" || typeof api.remove !== "function")
    return false;
  const id = randomUUID(),
    bytes = Buffer.from(id);
  const res = await api.put(prefix + "/_Verbindungstest/" + id + ".txt", bytes);
  if (!res?.pfad || !res.hash || res.vorhanden) return false;
  let ok;
  try {
    ok = bytes.equals(await api.get(res.pfad));
  } finally {
    const r = await api.remove(res.pfad, res.hash);
    if (!r?.geloescht) throw Error("SMB-Testdatei nicht entfernt");
  }
  return ok;
}
function dokument(info, pfad) {
  const { prefix } = pruefen(info);
  return prefix ? prefix + "/" + pfad : pfad;
}
module.exports = { status, pruefen, speichern, test, ziel, dokument };
