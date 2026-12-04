import type { MockRoute } from "./mock-utils";
import { jsonNoStore, paginate, problem, requireMockActor } from "./mock-utils";
import { listUsers } from "./group-store";

export function handleBdMock(params: {
  request: Request;
  route: MockRoute;
  requestId: string;
}): Response | null {
  const { request, route, requestId } = params;
  const instance = `/api/v1${route.path}`;

  const actorOrResponse = requireMockActor(request, route, requestId);
  if (actorOrResponse instanceof Response) return actorOrResponse;

  const url = new URL(request.url);

  if (route.path === "/views/active-visits") {
    return jsonNoStore(
      {
        total: 1,
        activeVisits: [
          {
            id_invitacion: "V020",
            fecha_creacion: "2025-04-27T09:30:00",
            fecha_hora_ingreso: "2025-04-27T12:00:00",
            fecha_hora_salida: null,
            estado: "En curso",
            codigo_invitado: "X005",
            invitado: "Diego Torres",
            correo_invitado: "diego.t@externo.com",
            codigo_anfitrion: "U004",
            anfitrion: "Pedro López",
            grupo_anfitrion: "G-VERDE",
          },
        ],
      },
      200,
      requestId,
    );
  }

  if (route.path === "/views/active-incidents") {
    return jsonNoStore(
      {
        total: 1,
        activeIncidents: [
          {
            id_incidente: "I010",
            fecha_incidente: "2025-04-28T15:10:00",
            descripcion: "Ruido reiterado en sala compartida",
            codigo_usuario: "U003",
            usuario: "Ana Ruiz",
            id_grupo_trabajo: "G-AZUL",
            grupo: "Azul",
            estado: "Activo",
          },
        ],
      },
      200,
      requestId,
    );
  }

  if (route.path === "/alerts/groups-without-members") {
    return jsonNoStore({ groupsWithoutMembers: [{ groupId: "G-NUEVO", name: "Grupo sin miembros", createdAt: "2026-11-30" }] }, 200, requestId);
  }

  if (route.path === "/alerts/users-without-group") {
    return jsonNoStore({ usersWithoutGroup: [{ userId: "U009", name: "Usuario Demo", email: "demo@coworking.com" }] }, 200, requestId);
  }

  if (route.path === "/alerts/inactive-users") {
    const days = Number(url.searchParams.get("days") ?? "30");
    return jsonNoStore(
      { inactiveUsers: [{ userId: "U007", name: "Usuario Inactivo", email: "inactivo@coworking.com", membershipEnd: `hace ${days} días` }] },
      200,
      requestId,
    );
  }

  if (route.path === "/reports/group-utilization") {
    return jsonNoStore(
      {
        groupId: "all",
        totalInventory: 10,
        totalActiveLoans: 9,
        overallPercentage: "90.00",
        groups: [
          { groupId: "G-AZUL", name: "Azul", totalInventory: 4, activeLoans: 4, percentage: "100.00" },
          { groupId: "G-VERDE", name: "Verde", totalInventory: 3, activeLoans: 2, percentage: "66.67" },
          { groupId: "G-AMARILLO", name: "Amarillo", totalInventory: 3, activeLoans: 3, percentage: "100.00" },
        ],
      },
      200,
      requestId,
    );
  }

  if (route.path === "/users/{userId}/details") {
    const user = listUsers({}).find((item) => item.id === route.params.userId);
    if (!user) return problem(404, "USER_NOT_FOUND", "Usuario no encontrado", instance, requestId);
    return jsonNoStore(
      {
        user,
        memberships: [{ role: "R02", group: user.primaryGroupId ?? "Sin grupo", from: "2025-01-15 08:00:00", to: "None", status: "activo" }],
        accesses: [],
        loans: [],
      },
      200,
      requestId,
    );
  }

  if (route.path === "/users/{userId}" && route.method === "DELETE") {
    const user = listUsers({}).find((item) => item.id === route.params.userId);
    if (!user) return problem(404, "USER_NOT_FOUND", "Usuario no encontrado", instance, requestId);
    return jsonNoStore(user, 200, requestId);
  }

  if (route.path === "/db/set-role") {
    const role = url.searchParams.get("role") ?? "";
    if (role !== "rol_consulta" && role !== "rol_operacion") {
      return problem(400, "VALIDATION_ERROR", "Rol inválido", instance, requestId);
    }
    return jsonNoStore(
      { message: `Rol ${role} establecido`, role, note: "En producción, el rol se aplica a nivel de conexión PostgreSQL" },
      200,
      requestId,
    );
  }

  if (route.path === "/test/transction-fail/{table}/{id}") {
    return problem(500, "FORCED_FAILURE_ROLLBACK", "FALLO FORZADO - la transacción hizo ROLLBACK y no se aplicó ningún cambio", instance, requestId);
  }

  if (route.path === "/users" && route.method === "GET" && url.searchParams.has("query")) {
    const query = (url.searchParams.get("query") ?? "").toLowerCase();
    return jsonNoStore(paginate(listUsers({ query }), url), 200, requestId);
  }

  return null;
}
