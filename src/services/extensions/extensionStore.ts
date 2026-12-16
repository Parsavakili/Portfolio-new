/**
 * Extension Store: Custom Personal Assistants, Shared Workspaces,
 * OAuth Connectors, and Educational/Practice Modes.
 */

export interface CustomAssistantProfile {
  id: string;
  name: string;
  nameFa: string;
  avatarIcon: string;
  systemPrompt: string;
  defaultModelId: string;
  temperature: number;
  tags: string[];
  isDefault?: boolean;
}

export interface SharedWorkspace {
  id: string;
  name: string;
  description: string;
  role: 'owner' | 'editor' | 'viewer';
  memberCount: number;
  promptTemplates: Array<{ id: string; title: string; template: string }>;
}

export interface OAuthConnectorSlot {
  id: 'google_drive' | 'slack' | 'google_calendar' | 'hubspot_crm';
  name: string;
  provider: string;
  connected: boolean;
  connectedAccount?: string;
  scopes: string[];
  lastSynced?: number;
}

export interface ExtensionPreferences {
  activeAssistantId: string | null;
  tutorModeEnabled: boolean; // Socratic step-by-step
  practiceModeEnabled: boolean; // Corrective feedback
  citationVerifierEnabled: boolean; // One-click source verification
  activeWorkspaceId: string | null;
}

const STORAGE_KEYS = {
  ASSISTANTS: 'parsa_custom_assistants_v1',
  WORKSPACES: 'parsa_workspaces_v1',
  CONNECTORS: 'parsa_oauth_connectors_v1',
  PREFERENCES: 'parsa_extension_prefs_v1',
};

const DEFAULT_ASSISTANTS: CustomAssistantProfile[] = [
  {
    id: 'asst-cuopt-specialist',
    name: 'cuOpt Math & Operations Research Scientist',
    nameFa: 'متخصص تحقیق در عملیات و حل مسائل بهینه‌سازی',
    avatarIcon: 'Cpu',
    systemPrompt:
      'You are a senior operations research scientist specializing in linear programming (LP), mixed-integer linear programming (MILP), and vehicle routing (VRP) using NVIDIA cuOpt. Always explain shadow prices and formulation constraints rigorously.',
    defaultModelId: 'nemotron-ultra-550b',
    temperature: 0.1,
    tags: ['Optimization', 'Math', 'NVIDIA cuOpt'],
    isDefault: true,
  },
  {
    id: 'asst-fullstack-architect',
    name: 'Distributed Systems & React Architect',
    nameFa: 'معمار ارشد سیستم‌های توزیع‌شده و فرانت‌اند',
    avatarIcon: 'Layers',
    systemPrompt:
      'You are a principal software architect. You design zero-timeout resilient systems, deterministic caches, and production-grade TypeScript/React web apps.',
    defaultModelId: 'kimi-k3-pro',
    temperature: 0.2,
    tags: ['Coding', 'Architecture', 'TypeScript'],
  },
];

const DEFAULT_CONNECTORS: OAuthConnectorSlot[] = [
  {
    id: 'google_drive',
    name: 'Google Drive Connector',
    provider: 'Google Workspace',
    connected: false,
    scopes: ['drive.readonly', 'drive.file'],
  },
  {
    id: 'slack',
    name: 'Slack Team Sync',
    provider: 'Slack Technologies',
    connected: false,
    scopes: ['channels:read', 'chat:write'],
  },
  {
    id: 'google_calendar',
    name: 'Google Calendar Event Logger',
    provider: 'Google Workspace',
    connected: false,
    scopes: ['calendar.events'],
  },
  {
    id: 'hubspot_crm',
    name: 'Enterprise CRM Sync',
    provider: 'HubSpot Inc.',
    connected: false,
    scopes: ['crm.objects.contacts.read'],
  },
];

export class ExtensionStore {
  private memoryMap = new Map<string, string>();

  private readStorage(key: string): string | null {
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        return window.localStorage.getItem(key);
      } catch {
        // fallback
      }
    }
    return this.memoryMap.get(key) ?? null;
  }

  private writeStorage(key: string, value: string): void {
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        window.localStorage.setItem(key, value);
      } catch {
        // fallback
      }
    }
    this.memoryMap.set(key, value);
  }

  getAssistants(): CustomAssistantProfile[] {
    const raw = this.readStorage(STORAGE_KEYS.ASSISTANTS);
    if (raw) {
      try {
        return JSON.parse(raw);
      } catch {
        // fallback
      }
    }
    return DEFAULT_ASSISTANTS;
  }

  saveAssistant(assistant: CustomAssistantProfile): void {
    const list = this.getAssistants();
    const idx = list.findIndex((a) => a.id === assistant.id);
    if (idx >= 0) {
      list[idx] = assistant;
    } else {
      list.push(assistant);
    }
    this.writeStorage(STORAGE_KEYS.ASSISTANTS, JSON.stringify(list));
  }

  deleteAssistant(id: string): void {
    const list = this.getAssistants().filter((a) => a.id !== id);
    this.writeStorage(STORAGE_KEYS.ASSISTANTS, JSON.stringify(list));
  }

  getPreferences(): ExtensionPreferences {
    const raw = this.readStorage(STORAGE_KEYS.PREFERENCES);
    if (raw) {
      try {
        return JSON.parse(raw);
      } catch {
        // fallback
      }
    }
    return {
      activeAssistantId: null,
      tutorModeEnabled: false,
      practiceModeEnabled: false,
      citationVerifierEnabled: true,
      activeWorkspaceId: null,
    };
  }

  updatePreferences(patch: Partial<ExtensionPreferences>): ExtensionPreferences {
    const current = this.getPreferences();
    const next = { ...current, ...patch };
    this.writeStorage(STORAGE_KEYS.PREFERENCES, JSON.stringify(next));
    return next;
  }

  getConnectors(): OAuthConnectorSlot[] {
    const raw = this.readStorage(STORAGE_KEYS.CONNECTORS);
    if (raw) {
      try {
        return JSON.parse(raw);
      } catch {
        // fallback
      }
    }
    return DEFAULT_CONNECTORS;
  }

  toggleConnector(id: string, connected: boolean, accountEmail = 'parsa@example.com'): void {
    const list = this.getConnectors();
    const target = list.find((c) => c.id === id);
    if (target) {
      target.connected = connected;
      target.connectedAccount = connected ? accountEmail : undefined;
      target.lastSynced = connected ? Date.now() : undefined;
      this.writeStorage(STORAGE_KEYS.CONNECTORS, JSON.stringify(list));
    }
  }
}

export const extensionStore = new ExtensionStore();
