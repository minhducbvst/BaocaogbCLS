import { CategoryKey, User } from '../types';
import { CATEGORIES } from '../data';

const CATEGORY_KEYS: CategoryKey[] = ['sieuAm', 'noiSoi', 'xQuang', 'dienTimLHN', 'xetNghiem'];

export function isCategoryKey(value: unknown): value is CategoryKey {
  return typeof value === 'string' && CATEGORY_KEYS.includes(value as CategoryKey);
}

export function mapDepartmentToCategory(code?: string | null, name?: string | null): CategoryKey | 'all' | null {
  const lowerCode = (code || '').trim().toLowerCase();
  const lowerName = (name || '').trim().toLowerCase();

  if (
    lowerCode === 'bgk-cls' ||
    lowerName.includes('giám khoa') ||
    lowerName === 'admin' ||
    lowerName.startsWith('admin ')
  ) {
    return 'all';
  }

  if (lowerCode === 'sa' || lowerName.includes('siêu âm') || lowerName.includes('sieu am')) {
    return 'sieuAm';
  }

  if (lowerCode === 'ns' || lowerName.includes('nội soi') || lowerName.includes('noi soi')) {
    return 'noiSoi';
  }

  if (
    lowerCode === 'xq' ||
    lowerName.includes('x-quang') ||
    lowerName.includes('x quang') ||
    lowerName.includes('xquang') ||
    lowerName.includes('clvt') ||
    lowerName.includes('ct scan') ||
    lowerName.includes('ct-scan') ||
    lowerName.includes('& ct')
  ) {
    return 'xQuang';
  }

  if (
    lowerCode === 'dt-lhn' ||
    lowerName.includes('điện tim') ||
    lowerName.includes('dien tim') ||
    lowerName.includes('lưu huyết') ||
    lowerName.includes('luu huyet') ||
    lowerName.includes('lhn')
  ) {
    return 'dienTimLHN';
  }

  if (lowerCode === 'xn' || lowerName.includes('xét nghiệm') || lowerName.includes('xet nghiem')) {
    return 'xetNghiem';
  }

  return null;
}

export function getUserDepartmentCategory(user?: User | null): CategoryKey | null {
  if (!user) return null;
  if (isCategoryKey(user.role)) return user.role;
  // Pure admin accounts oversee the entire department unless a specific room login selected otherwise
  if (user.role === 'admin') return null;

  const mapped = mapDepartmentToCategory(undefined, user.departmentName);
  return mapped && mapped !== 'all' ? mapped : null;
}

export function getCategoryDisplayName(category: CategoryKey | 'all'): string {
  if (category === 'all') return 'Toàn khoa Cận lâm sàng';
  const found = CATEGORIES.find((cat) => cat.key === category);
  return found ? found.name : category;
}

export interface DepartmentLike {
  id?: string;
  name?: string;
  code?: string;
  headId?: string;
  headName?: string;
}

export function normalizeHeadName(headName?: string | null): string {
  const trimmed = (headName || '').trim();
  if (!trimmed) return '';
  const lower = trimmed.toLowerCase();
  if (
    lower === 'chưa chỉ định' ||
    lower === 'chưa chỉ định trưởng khoa/phòng' ||
    lower === 'trưởng khoa/phòng'
  ) {
    return '';
  }
  return trimmed;
}

export function resolveDepartmentHead(
  dept?: DepartmentLike | null,
  users: User[] = []
): { user: User | null; name: string } {
  if (!dept) return { user: null, name: '' };

  const headId = (dept.headId || '').trim();
  if (headId) {
    const matchedById = users.find((u) => u.id === headId);
    if (matchedById) {
      return { user: matchedById, name: matchedById.name };
    }
    const validName = normalizeHeadName(dept.headName);
    if (validName) {
      return { user: null, name: validName };
    }
  }

  const validHeadName = normalizeHeadName(dept.headName);
  if (validHeadName) {
    const matchedByNameAndDept =
      users.find((u) => u.name === validHeadName && u.departmentName === dept.name) ||
      users.find((u) => u.name === validHeadName);
    return { user: matchedByNameAndDept || null, name: matchedByNameAndDept ? matchedByNameAndDept.name : validHeadName };
  }

  return { user: null, name: '' };
}

export function resolveDepartmentHeadByCategory(
  categoryKey: CategoryKey,
  departments: DepartmentLike[] = [],
  users: User[] = []
): string {
  if (!departments || departments.length === 0) return '';
  const matchedDept = departments.find(
    (dept) => mapDepartmentToCategory(dept.code, dept.name) === categoryKey
  );
  if (!matchedDept) return '';
  return resolveDepartmentHead(matchedDept, users).name;
}

