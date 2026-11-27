import {
  Building2, Contact, FileText, MapPin, MonitorSmartphone, Phone, UserRound,
} from '@lucide/vue'
import type { Component } from 'vue'
import type { EntityType, RiskLevel } from './data'

export const entityIcons: Record<EntityType, Component> = {
  persona: UserRound,
  negocio: Building2,
  solicitud: FileText,
  telefono: Phone,
  dispositivo: MonitorSmartphone,
  direccion: MapPin,
  referencia: Contact,
}

export const entityTypeLabels: Record<EntityType, string> = {
  persona: 'Persona',
  negocio: 'Negocio',
  solicitud: 'Solicitud',
  telefono: 'Teléfono',
  dispositivo: 'Dispositivo',
  direccion: 'Dirección',
  referencia: 'Referencia',
}

export function severityClass(severity: RiskLevel) {
  return `risk-${severity.toLocaleLowerCase('es')}`
}
