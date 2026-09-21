const BANK_COLOR_MAP = {
  absa: "#cf423a",
  nedbank: "#009346",
  "standard bank": "#0033A0",
  standardbank: "#0033A0",
  fnb: "#009999",
  capitec: "#ff0000",
};

const DEFAULT_COLOR = "#94a3b8";

function normalizeBankName(name) {
  return (name || "").toLowerCase().trim().replace(/\s+/g, " ");
}

export function getBankColor(bankName) {
  return BANK_COLOR_MAP[normalizeBankName(bankName)] || DEFAULT_COLOR;
}

export function getBankColorPalette(bankDistribution) {
  return bankDistribution.map((item) => getBankColor(item.name));
}

export function getAllBankColors() {
  return { ...BANK_COLOR_MAP };
}  