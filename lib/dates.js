const f = (d) => d.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
export const todayIST = () => f(new Date());
export const daysAgoIST = (n) => f(new Date(Date.now() - n * 864e5));
export const isSundayIST = () => new Date().toLocaleDateString("en-US", { timeZone: "Asia/Kolkata", weekday: "short" }) === "Sun";
