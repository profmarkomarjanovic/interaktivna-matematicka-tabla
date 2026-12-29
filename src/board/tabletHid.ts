export interface HidTabletInfo {
  vendorId: number;
  productId: number;
  vendorName: string;
  productName: string;
  opened: boolean;
  hasDigitizerCollection: boolean;
  collectionsCount: number;
}

export interface HidReportSample {
  timestamp: number;
  reportId: number;
  hexBytes: string;
  byteLength: number;
}

export const KNOWN_TABLET_VENDORS: Record<number, string> = {
  0x056a: 'Wacom',
  0x256c: 'Huion / Gaomon',
  0x28bd: 'XP-Pen / UGEE / Xenx',
  0x2feb: 'Veikk',
  0x172f: 'Waltop',
  0x045e: 'Microsoft Surface',
  0x0b57: 'Hanvon',
  0x2179: 'Acepen / Parblo',
  0x5543: 'UC-Logic',
};

interface HidCollectionLike {
  usagePage?: number;
  usage?: number;
}

interface HidDeviceLike {
  vendorId: number;
  productId: number;
  productName?: string;
  opened?: boolean;
  collections?: HidCollectionLike[];
  open?: () => Promise<void>;
  close?: () => Promise<void>;
  addEventListener?: (type: string, listener: (ev: any) => void) => void;
  removeEventListener?: (type: string, listener: (ev: any) => void) => void;
}

function getNavigatorHid(): {
  getDevices: () => Promise<HidDeviceLike[]>;
  requestDevice: (opts: { filters: Array<{ usagePage?: number; vendorId?: number }> }) => Promise<HidDeviceLike[]>;
} | null {
  if (typeof navigator === 'undefined') return null;
  const nav = navigator as unknown as { hid?: any };
  return nav.hid ?? null;
}

export function isWebHidSupported(): boolean {
  return getNavigatorHid() !== null;
}

export function formatHexId(id: number): string {
  return `0x${id.toString(16).toUpperCase().padStart(4, '0')}`;
}

export function describeHidDevice(dev: HidDeviceLike): HidTabletInfo {
  const collections = dev.collections ?? [];
  const hasDigitizerCollection = collections.some((c) => c.usagePage === 0x0d);
  return {
    vendorId: dev.vendorId,
    productId: dev.productId,
    vendorName: KNOWN_TABLET_VENDORS[dev.vendorId] ?? 'Nepoznat proizvođač',
    productName: dev.productName || 'HID Digitizer / Tablet',
    opened: Boolean(dev.opened),
    hasDigitizerCollection,
    collectionsCount: collections.length,
  };
}

export async function listPermittedHidTablets(): Promise<HidDeviceLike[]> {
  const hid = getNavigatorHid();
  if (!hid) return [];
  try {
    return await hid.getDevices();
  } catch {
    return [];
  }
}

export async function requestHidTabletDevice(): Promise<HidDeviceLike | null> {
  const hid = getNavigatorHid();
  if (!hid) return null;
  const filters: Array<{ usagePage?: number; vendorId?: number }> = [
    { usagePage: 0x0d }, // Digitizers (Pen / Stylus / Touch)
    ...Object.keys(KNOWN_TABLET_VENDORS).map((vid) => ({ vendorId: Number(vid) })),
  ];
  const devices = await hid.requestDevice({ filters });
  if (!devices || devices.length === 0) return null;
  const dev = devices[0];
  if (!dev.opened && dev.open) {
    await dev.open();
  }
  return dev;
}

export function formatHidReportSample(reportId: number, data: DataView): HidReportSample {
  const bytes: string[] = [];
  const len = Math.min(data.byteLength, 16);
  for (let i = 0; i < len; i++) {
    bytes.push(data.getUint8(i).toString(16).toUpperCase().padStart(2, '0'));
  }
  return {
    timestamp: Date.now(),
    reportId,
    hexBytes: bytes.join(' ') + (data.byteLength > 16 ? ' …' : ''),
    byteLength: data.byteLength,
  };
}
