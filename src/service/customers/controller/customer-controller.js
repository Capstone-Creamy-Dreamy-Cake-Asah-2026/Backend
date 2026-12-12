import customerRepositories from "../repositories/customer-repositories.js";
import response from "../../../utils/response.js";
import { InvariantError } from "../../../exceptions/index.js";

export const addCustomer = async (req, res, next) => {
  const { name, email, phone } = req.body;
  const customer = await customerRepositories.addUser(name, email, phone);
  if (!customer) {
    return next(new InvariantError("Akun gagal ditambahkan"));
  }
  return response(res, 201, "Akun berhasil ditambahkan", customer);
};
