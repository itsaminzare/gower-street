// Copyright (c) 2026 Mohammadamin Zare, University College London. All rights reserved. See LICENSE.
// The holdings the ISA page understands: popular UK ISA shares, trusts and funds, with a Yahoo symbol
// (used offline to measure sensitivities) and a sector tag (used for sector-specific event effects).

// Market factors that world events move. Each holding's sensitivity to each one is measured from
// weekly prices (scripts/isa-betas.mjs); an event's scenario says how far each factor would move.
export const FACTORS = [
  { id: "world", label: "World shares", proxy: "VWRL.L", desc: "Global stock markets (Vanguard FTSE All-World, in pounds)" },
  { id: "oil", label: "Oil", proxy: "BZ=F", desc: "Brent crude, the world oil benchmark" },
  { id: "gold", label: "Gold", proxy: "GC=F", desc: "Gold, the classic safe haven" },
  { id: "gbp", label: "Pound vs dollar", proxy: "GBPUSD=X", desc: "Sterling against the US dollar (up = stronger pound)" },
  { id: "gilts", label: "UK gilts", proxy: "IGLT.L", desc: "UK government bond prices (they fall when interest rates rise)" },
];

export const SECTORS = {
  energy: "Oil & gas", airlines: "Airlines", travel: "Travel & leisure", defence: "Defence", banks: "Banks",
  insurers: "Insurers & asset managers", miners: "Mining", goldminers: "Gold & silver miners", staples: "Food, drink & tobacco",
  pharma: "Pharmaceuticals", utilities: "Utilities", telecoms: "Telecoms", housebuilders: "Housebuilders", retail: "Retail",
  tech: "Technology & growth", industrials: "Industrials", globaleq: "Global equity fund", usaeq: "US equity fund",
  ukeq: "UK equity fund", emeq: "Emerging markets fund", bonds: "Bonds", gold: "Gold", multi: "Mixed (shares & bonds)",
};

// sym: Yahoo symbol; name: what people call it; sector: from SECTORS
export const HOLDINGS = [
  // Funds, ETFs and trusts most often held in ISAs
  { sym: "VWRL.L", name: "Vanguard FTSE All-World ETF", sector: "globaleq" },
  { sym: "VUSA.L", name: "Vanguard S&P 500 ETF", sector: "usaeq" },
  { sym: "ISF.L", name: "iShares Core FTSE 100 ETF", sector: "ukeq" },
  { sym: "VMID.L", name: "Vanguard FTSE 250 ETF", sector: "ukeq" },
  { sym: "VFEM.L", name: "Vanguard FTSE Emerging Markets ETF", sector: "emeq" },
  { sym: "EQQQ.L", name: "Invesco Nasdaq-100 ETF", sector: "tech" },
  { sym: "SMT.L", name: "Scottish Mortgage Investment Trust", sector: "tech" },
  { sym: "FCIT.L", name: "F&C Investment Trust", sector: "globaleq" },
  { sym: "CTY.L", name: "City of London Investment Trust", sector: "ukeq" },
  { sym: "IGLT.L", name: "iShares Core UK Gilts ETF", sector: "bonds" },
  { sym: "SGLN.L", name: "iShares Physical Gold ETC", sector: "gold" },
  { sym: "VGOV.L", name: "Vanguard UK Gilt ETF", sector: "bonds" },
  // FTSE 100 and popular UK shares
  { sym: "SHEL.L", name: "Shell", sector: "energy" },
  { sym: "BP.L", name: "BP", sector: "energy" },
  { sym: "HBR.L", name: "Harbour Energy", sector: "energy" },
  { sym: "CNA.L", name: "Centrica", sector: "utilities" },
  { sym: "IAG.L", name: "IAG (British Airways)", sector: "airlines" },
  { sym: "EZJ.L", name: "easyJet", sector: "airlines" },
  { sym: "WIZZ.L", name: "Wizz Air", sector: "airlines" },
  { sym: "JET2.L", name: "Jet2", sector: "airlines" },
  { sym: "IHG.L", name: "InterContinental Hotels (IHG)", sector: "travel" },
  { sym: "BA.L", name: "BAE Systems", sector: "defence" },
  { sym: "RR.L", name: "Rolls-Royce", sector: "industrials" },
  { sym: "QQ.L", name: "QinetiQ", sector: "defence" },
  { sym: "BAB.L", name: "Babcock International", sector: "defence" },
  { sym: "HSBA.L", name: "HSBC", sector: "banks" },
  { sym: "LLOY.L", name: "Lloyds Banking Group", sector: "banks" },
  { sym: "BARC.L", name: "Barclays", sector: "banks" },
  { sym: "NWG.L", name: "NatWest", sector: "banks" },
  { sym: "LGEN.L", name: "Legal & General", sector: "insurers" },
  { sym: "AV.L", name: "Aviva", sector: "insurers" },
  { sym: "RIO.L", name: "Rio Tinto", sector: "miners" },
  { sym: "GLEN.L", name: "Glencore", sector: "miners" },
  { sym: "AAL.L", name: "Anglo American", sector: "miners" },
  { sym: "ANTO.L", name: "Antofagasta", sector: "miners" },
  { sym: "FRES.L", name: "Fresnillo", sector: "goldminers" },
  { sym: "ULVR.L", name: "Unilever", sector: "staples" },
  { sym: "DGE.L", name: "Diageo", sector: "staples" },
  { sym: "BATS.L", name: "British American Tobacco", sector: "staples" },
  { sym: "TSCO.L", name: "Tesco", sector: "retail" },
  { sym: "AZN.L", name: "AstraZeneca", sector: "pharma" },
  { sym: "GSK.L", name: "GSK", sector: "pharma" },
  { sym: "NG.L", name: "National Grid", sector: "utilities" },
  { sym: "SSE.L", name: "SSE", sector: "utilities" },
  { sym: "BT-A.L", name: "BT Group", sector: "telecoms" },
  { sym: "VOD.L", name: "Vodafone", sector: "telecoms" },
  { sym: "PSN.L", name: "Persimmon", sector: "housebuilders" },
  { sym: "TW.L", name: "Taylor Wimpey", sector: "housebuilders" },
  { sym: "OCDO.L", name: "Ocado", sector: "tech" },
  { sym: "REL.L", name: "RELX", sector: "industrials" },
];

// A ready-made example ISA (≈ £20,000) so a first-time visitor sees the idea before typing anything
export const SAMPLE = [
  ["VWRL.L", 6000], ["ISF.L", 3000], ["SHEL.L", 2000], ["BA.L", 1500], ["LLOY.L", 1500],
  ["EZJ.L", 1200], ["AZN.L", 1500], ["SGLN.L", 1300], ["PSN.L", 1000], ["IGLT.L", 1000],
];
