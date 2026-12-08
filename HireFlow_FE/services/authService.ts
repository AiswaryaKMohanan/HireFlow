import api from "./api";

export interface LoginData{
    email:string
    password:string
}

export const  loginUser = async (data: LoginData) => {
  const response = await api.post("/auth/login", data);
  console.log(response);
  
  return response.data;
};