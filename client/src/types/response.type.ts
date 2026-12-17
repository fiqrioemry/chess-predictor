export type ResponseSuccess<T> = {
  success: true;
  message: string;
  data: T;
  meta?: unknown;
  status: number;
};

export type ResponseError = {
  success: false;
  message: string;
  status: number;
  code: string;
  errors?: Record<string, string>;
};
