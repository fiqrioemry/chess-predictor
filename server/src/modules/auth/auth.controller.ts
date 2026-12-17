import { Context } from "hono";
import { AuthService } from "@/modules/auth/auth.service";
import { responseOK } from "@/utils/response";
import { loginRequest } from "@/modules/auth/auth.schema";
import { authSuccessMessage } from "@/config/constant/auth.constant";

export class AuthController {
  static async login(c: Context) {
    const request = loginRequest.parse(await c.req.json());
    const response = await AuthService.login(c, request);
    return responseOK(c, authSuccessMessage.LOGIN_SUCCESS, response);
  }

  static async refreshToken(c: Context) {
    const user = c.get("user");
    const response = await AuthService.refreshToken(c, user.ssid, user.userId);
    return responseOK(c, authSuccessMessage.REFRESH_SUCCESS, response);
  }

  static async getMe(c: Context) {
    const user = c.get("user");
    const response = await AuthService.getMe(c, user.userId);
    return responseOK(c, authSuccessMessage.GET_ME_SUCCESS, response);
  }
}
