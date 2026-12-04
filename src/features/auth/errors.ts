import { ApiProblemError } from "@/lib/api/problem";

export interface AuthErrorView {
  title: string;
  description: string;
  code: string;
  requestId?: string;
}

export function toAuthErrorView(error: unknown): AuthErrorView {
  if (error instanceof ApiProblemError) {
    const base = {
      code: error.code,
      requestId: error.requestId,
    };

    switch (error.code) {
      case "INVALID_CREDENTIALS":
        return {
          ...base,
          title: "No pudimos validar tus datos",
          description:
            "Documento o contraseña incorrectos. Si olvidaste la contraseña, contacta a administración.",
        };
      case "PASSWORD_CHANGE_REQUIRED":
        return {
          ...base,
          title: "Cambio de contraseña requerido",
          description: "Debes actualizar tu contraseña temporal antes de continuar.",
        };
      case "SESSION_EXPIRED":
        return {
          ...base,
          title: "Tu sesión expiró",
          description: "Inicia sesión nuevamente para continuar.",
        };
      case "CSRF_VALIDATION_FAILED":
        return {
          ...base,
          title: "La solicitud no es válida",
          description: "Recarga la página e inténtalo nuevamente.",
        };
      case "RATE_LIMIT_EXCEEDED":
        return {
          ...base,
          title: "Demasiados intentos",
          description: "Espera un momento antes de volver a intentarlo.",
        };
      case "BFF_CONFIGURATION_ERROR":
      case "UPSTREAM_UNAVAILABLE":
        return {
          ...base,
          title: "Servicio no disponible",
          description: "No pudimos contactar el servicio. Intenta más tarde.",
        };
      case "DATABASE_UNAVAILABLE":
        return {
          ...base,
          title: "Base de datos no disponible",
          description: "La base de datos no responde en este momento. Tus datos están a salvo; intenta de nuevo en unos minutos.",
        };
      case "VALIDATION_ERROR":
        return {
          ...base,
          title: "Revisa los datos ingresados",
          description: error.detail,
        };
      default:
        return {
          ...base,
          title: error.title || "No fue posible completar la solicitud",
          description: error.detail,
        };
    }
  }

  if (error instanceof TypeError) {
    return {
      title: "Sin conexión",
      description: "Revisa tu conexión e inténtalo nuevamente.",
      code: "NETWORK_ERROR",
    };
  }

  return {
    title: "No fue posible completar la solicitud",
    description: "Intenta nuevamente. Si el problema continúa, contacta a administración.",
    code: "UNKNOWN_ERROR",
  };
}
