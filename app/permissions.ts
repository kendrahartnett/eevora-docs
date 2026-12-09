export type Role = "owner" | "admin" | "staff";
export function can(role: Role, capability: "work" | "waive" | "approveEmail" | "pauseEmail" | "manageStaff" | "enableAutomatic" | "manageAdmins" | "transferOwnership", delegatedWaiver = false) {
  switch (capability) {
    case "work": return true;
    case "waive": return role !== "staff" || delegatedWaiver;
    case "approveEmail":
    case "pauseEmail":
    case "manageStaff": return role !== "staff";
    case "enableAutomatic":
    case "manageAdmins":
    case "transferOwnership": return role === "owner";
  }
}
