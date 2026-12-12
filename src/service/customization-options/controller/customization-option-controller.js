import customizationOptionRepositories from "../repositories/customization-option-repositories.js";
import { NotFoundError } from "../../../exceptions/index.js";
import response from "../../../utils/response.js";

export const getCustomizeOptionOrder = async (req, res, next) => {
  const products =
    await customizationOptionRepositories.getCustomizeOptionOrder();
  if (!products) {
    return next(new NotFoundError("Produk tidak ditemukan"));
  }
  return response(res, 200, "Produk berhasil ditampilkkan", products);
};
