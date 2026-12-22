type CookieOptions = Record<string, unknown>;

/** 테스트에서 next/headers 의 cookies() 를 대신하는 쿠키 통 (setup.ts) */
export const jar = {
  values: new Map<string, { value: string; options: CookieOptions }>(),
  get(name: string) {
    const c = jar.values.get(name);
    return c && { name, value: c.value };
  },
  set(name: string, value: string, options: CookieOptions = {}) {
    jar.values.set(name, { value, options });
  },
  delete(target: string | { name: string }) {
    jar.values.delete(typeof target === 'string' ? target : target.name);
  },
};
