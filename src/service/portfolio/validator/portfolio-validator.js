import Joi from "joi";

export const addPortfolioPayloadSchema = Joi.object({
  name: Joi.string().max(100),
  categoryId: Joi.string().required(),
  cakeTypeSpec: Joi.string().required().max(500),
  baseCake: Joi.string().required(),
  flavor: Joi.string().required(),
  completionDate: Joi.date().required(),
  realizedPrice: Joi.number().required(),
  visibilityStatus: Joi.string().required(),
});

export const editBusinessPayloadSchema = Joi.object({
  business_name: Joi.string().max(100),
  industry: Joi.string().max(100),
  phone_number: Joi.string().max(20),
  address: Joi.string().max(200),
  modal: Joi.number().min(0),
});
