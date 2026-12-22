import axios from 'axios';
import { CATALOG_URL } from '../config/api';

export const getProductExtras = async () =>
  (await axios.get(`${CATALOG_URL}/product-extras`)).data;
