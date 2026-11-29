import type { components } from "@/lib/api/schema";

type SessionResponse = components["schemas"]["SessionResponse"];

export const DEMO_USERS: Record<
  string,
  {
    requiresPasswordChange: boolean;
    user: SessionResponse["user"];
    memberships: SessionResponse["memberships"];
  }
> = {
  "20232020172": {
    requiresPasswordChange: false,
    user: {
      id: "U001",
      documentNumber: "20232020172",
      firstName: "Valentina",
      lastName: "Rojas",
      email: "vrojas@udistrital.edu.co",
      globalRole: "MEMBER",
      primaryGroupId: "G-GLUD",
      active: true,
      createdAt: "2026-11-27T14:30:00Z",
    },
    memberships: [
      {
        groupId: "G-GLUD",
        groupName: "GLUD",
        groupRole: "MEMBER",
        status: "ACTIVE",
      },
    ],
  },
  "1000000001": {
    requiresPasswordChange: true,
    user: {
      id: "U002",
      documentNumber: "1000000001",
      firstName: "Camilo",
      lastName: "Méndez",
      email: "cmendez@udistrital.edu.co",
      globalRole: "GLOBAL_ADMIN",
      primaryGroupId: "G-GLUD",
      active: true,
      createdAt: "2026-11-27T14:30:00Z",
    },
    memberships: [
      {
        groupId: "G-GLUD",
        groupName: "GLUD",
        groupRole: "GROUP_ADMIN",
        status: "ACTIVE",
      },
    ],
  },
  "1000000002": {
    requiresPasswordChange: false,
    user: {
      id: "U003",
      documentNumber: "1000000002",
      firstName: "Sofia",
      lastName: "Zambrano",
      email: "szambrano@udistrital.edu.co",
      globalRole: "MEMBER",
      primaryGroupId: "G-AZUL",
      active: true,
      createdAt: "2026-11-27T14:30:00Z",
    },
    memberships: [
      {
        groupId: "G-AZUL",
        groupName: "Azul",
        groupRole: "GROUP_ADMIN",
        status: "ACTIVE",
      },
    ],
  },
  "1000000003": {
    requiresPasswordChange: false,
    user: {
      id: "U004",
      documentNumber: "1000000003",
      firstName: "Diego",
      lastName: "Mora",
      email: "dmora@udistrital.edu.co",
      globalRole: "MEMBER",
      primaryGroupId: "G-GLUD",
      active: true,
      createdAt: "2026-11-27T14:30:00Z",
    },
    memberships: [],
  },
};
