export const kyotoTrip = {
  title: "京都慢行",
  destinationId: "dest_kyoto",
  days: 3,
  budget: 3000,
  estimated: 2250,
  stops: [
    { id: "poi_kyoto_001", name: "清水寺", category: "景点", fee: "¥30 · 门票估算", note: "从清水坂步行上山，预留充足时间。" },
    { id: "poi_kyoto_002", name: "祇园白川", category: "街区", fee: "免费 · 样本参考", note: "沿白川散步，留意桥边的小巷。" },
  ],
  slots: ["09:00", "12:30"],
} as const;

export const travelColors = {
  ink: "#242c26", muted: "#616b61", green: "#325b48", line: "#e2e2d8",
  paper: "#fbfaf6", background: "#f4f3ed", lime: "#d9ee8d", softGreen: "#e4edcf",
  darkGreen: "#25382f", danger: "#a34248",
} as const;
