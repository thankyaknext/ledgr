/**
 * CSR Machine Inc. staff. Shared by the demo seed (local) and setup:shop (hosted).
 * Sign-ins use the placeholder domain until real addresses are added.
 */
export const STAFF_DOMAIN = "csrmachine.test";

/** Temporary password for every account. Each person should change it under Account. */
export const TEMP_PASSWORD = "fenix123";

export type StaffRole = "owner" | "admin" | "supervisor" | "operator";

export interface StaffMember {
  key: string;
  email: string;
  name: string;
  title: string;
  role: StaffRole;
  departments: string[];
}

const OPERATOR_DEPARTMENTS = ["saw", "turning", "milling"];
const email = (local: string) => `${local}@${STAFF_DOMAIN}`;

export const STAFF: StaffMember[] = [
  { key: "robert", email: email("robert.katana"), name: "Robert Katana", title: "CEO", role: "owner", departments: [] },
  { key: "jeffrey", email: email("jeffrey.penalba"), name: "Jeffrey Penalba", title: "Day Supervisor", role: "supervisor", departments: ["saw", "turning", "milling", "maintenance"] },
  { key: "justin", email: email("justin.brunner"), name: "Justin Brunner", title: "Machinist", role: "operator", departments: OPERATOR_DEPARTMENTS },
  { key: "zareef", email: email("zareef.rezai"), name: "Zareef Rezai", title: "Operator", role: "operator", departments: OPERATOR_DEPARTMENTS },
  { key: "ibrahim", email: email("ibrahim.gumati"), name: "Ibrahim Gumati", title: "Operator", role: "operator", departments: OPERATOR_DEPARTMENTS },
  { key: "wilbert", email: email("wilbert.banugon"), name: "Wilbert Banugon", title: "Operator", role: "operator", departments: OPERATOR_DEPARTMENTS },
  { key: "udaypal", email: email("udaypal.singh"), name: "Udaypal Singh", title: "Operator", role: "operator", departments: OPERATOR_DEPARTMENTS },
  { key: "tyler", email: email("tyler.hann"), name: "Tyler Hann", title: "Operator", role: "operator", departments: OPERATOR_DEPARTMENTS },
  { key: "vinzent", email: email("vinzent"), name: "Vinzent", title: "Operator", role: "operator", departments: OPERATOR_DEPARTMENTS },
  { key: "abobacker", email: email("abobacker.shebani"), name: "Abobacker Shebani", title: "Operator", role: "operator", departments: OPERATOR_DEPARTMENTS },
];
