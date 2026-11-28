// Packing List emails (2026-11-28): the list as an email block, shared by
// the booking confirmation, the 3-day reminder and the "list updated" email.
// Pure (no Firebase), tested in packingEmail.test.mjs.
import { packingListLines } from "./packingList.js";

export const PACKING_MARKER = "<!-- ============ SIGN OFF ============ -->";

function esc(s) {
  return String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

export function packingEventUrl(eventId) {
  return `https://playerapp.airsoftatlas.app/?event=${encodeURIComponent(eventId)}`;
}

// The whole list (required first in each section) as a <tr> block, with a
// "Check it off in Atlas" button. `missing` (optional) = Set of item ids to
// highlight as not yet packed, for the reminder.
export function renderPackingBlock(list, eventId, { title = "Packing list", note = "", missing = null } = {}) {
  const sections = packingListLines(list);
  if (!sections.length) return "";
  const rows = sections.map((s) => {
    const head = s.section
      ? `<div style="font-family:'IBM Plex Mono','Courier New',monospace; font-size:10px; font-weight:600; letter-spacing:0.1em; color:#686C72; text-transform:uppercase; margin:14px 0 6px;">${esc(s.section)}</div>`
      : "";
    const items = s.items.map((i) => {
      const flag = i.required ? ` <span style="font-family:'IBM Plex Mono','Courier New',monospace; font-size:9px; font-weight:600; letter-spacing:0.06em; color:#1554B8;">REQUIRED</span>` : "";
      const qty = i.qty ? ` <span style="color:#686C72;">&middot; ${esc(i.qty)}</span>` : "";
      const noteLine = i.note ? `<div style="font-size:12px; color:#9A9D9F; margin-top:2px;">${esc(i.note)}</div>` : "";
      const box = missing && i.id && missing.has(i.id) ? "&#9744;" : i.required ? "&#9632;" : "&#9643;";
      return `<tr><td style="padding:4px 10px 4px 0; vertical-align:top; color:${i.required ? "#1554B8" : "#9A9D9F"}; font-size:12px; width:14px;">${box}</td><td style="padding:4px 0; font-family:Helvetica,Arial,sans-serif; font-size:14px; line-height:1.45; color:#2A2E33;">${esc(i.label)}${qty}${flag}${noteLine}</td></tr>`;
    }).join("");
    return `${head}<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${items}</table>`;
  }).join("");
  return `<tr>
    <td class="atlas-px" style="padding:28px 40px 0;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
        <td style="background:#F2F2ED; border:1px solid #E4E4DC; border-radius:10px; padding:22px 24px;">
          <div style="font-family:'Space Grotesk',Helvetica,Arial,sans-serif; font-weight:700; font-size:16px; color:#002C48;">${esc(title)}</div>
          ${note ? `<div style="font-family:Helvetica,Arial,sans-serif; font-size:13px; line-height:1.55; color:#4E5257; margin-top:4px;">${esc(note)}</div>` : ""}
          ${rows}
          <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin-top:18px;"><tr>
            <td style="background:#1554B8; border-radius:999px;">
              <a href="${packingEventUrl(eventId)}" style="display:inline-block; padding:11px 22px; font-family:'Space Grotesk',Helvetica,Arial,sans-serif; font-weight:700; font-size:14px; color:#FFFFFF; text-decoration:none;">Check it off in Atlas</a>
            </td>
          </tr></table>
        </td>
      </tr></table>
    </td>
  </tr>
`;
}

// Drops the block into a finished email just above its sign-off. Emails
// without the marker get it appended before </table> as a fallback.
export function insertPackingBlock(html, block) {
  if (!block) return html;
  if (html.includes(PACKING_MARKER)) return html.replace(PACKING_MARKER, `${block}\n  ${PACKING_MARKER}`);
  const at = html.lastIndexOf("</table>");
  return at === -1 ? html + block : html.slice(0, at) + block + html.slice(at);
}

// "YYYY-MM-DD" n days after a "YYYY-MM-DD".
export function addDaysStr(dateStr, n) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateStr || ""));
  if (!m) return null;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + n));
  return d.toISOString().slice(0, 10);
}

// Today's date ("YYYY-MM-DD") in a time zone.
export function localDateIn(timeZone, nowMs = Date.now()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(nowMs));
}
