export type ApiFetchResult<T=unknown> = { data:T; status:number };
export declare function apiFetch<T=unknown>(path:string, options?:RequestInit, retry?:number):Promise<ApiFetchResult<T>>;
