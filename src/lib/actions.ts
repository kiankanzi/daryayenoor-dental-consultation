import type * as core from "./core";

// The functions of core.ts that may be asked for from outside, by name. The server runs nothing
// that is not on this list, and the page-facing module (api.ts) can only name what is on it.

export const ACTIONS = [
  "requestOtp", "verifyOtp", "getCurrentUser", "completeProfile", "logout", "listDemoAccounts", "resetDemo", "getPerson", "listDoctors", "listQueue",
  "claimPatient", "confirmContact", "listMyPatients", "getPatient", "getToothMarks", "listCases", "createCase", "setCaseTeam", "saveDiagnosis",
  "setCaseClosed", "getAvailableSlots", "bookAppointment", "rescheduleAppointment", "getRescheduleSlots", "getDoctorCalendar", "getRescheduleCalendar", "cancelAppointment", "joinCall", "getCall",
  "listAppointments", "listMyAppointments", "listFiles", "uploadFile", "updateFileDetails", "getFileMeta", "deleteFile", "listPayments", "addPayment", "removePayment",
  "listDoctorPatients", "listDoctorAppointments", "completeAppointment", "setMyHours", "listReferrals", "listInvitations", "createReferral",
  "replyReferral", "listPlans", "addPlanItem", "removePlanItem", "setPlanItemStatus", "setPlanSummary", "submitPlan", "listTreatments",
  "setTreatment", "addTreatment", "removeTreatment", "listUsers", "createUser", "updateUser", "setUserActive", "listAllPatients", "assignConsultant",
  "getOverview", "listActivity", "getClinicInfo", "setClinicInfo", "setVideoCalls", "listThreads", "countUnread", "getThread", "markThreadRead", "sendMessage",
  "listNotices", "countUnreadNotices", "markNoticesRead", "listTimeline", "listSurveys", "answerSurvey", "markTourSeen", "listSms", "getSmsSetup",
] as const satisfies readonly (keyof typeof core)[];

export type ActionName = (typeof ACTIONS)[number];
