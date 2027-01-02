import axios from 'axios';
import { API_URL } from '../config/api';

const API_ENDPOINT = `${API_URL}/helados/sale`;

export const saveSales = async (sale, branchId) => {
  try {
    console.log("Datos enviados para guardar la pinta:", sale);
    console.log("Sucursal:", branchId);

    const response = await axios.post(API_ENDPOINT, sale, {
      params: {
        ...(branchId ? { branchId } : {})
      }
    });

    return response.data;
  } catch (error) {
    console.error("Error al guardar la pinta:");
    console.error("Status:", error.response?.status);
    console.error("Mensaje:", error.response?.data);
    console.error("Payload:", error.config?.data);
    throw error;
  }
};

export const getSalesHistory = async (branchId, page = 0, size = 50, filters = {}) => {
  const date = String(filters.date || '').trim();
  const username = String(filters.username || '').trim();
  const paymentMethod = String(filters.paymentMethod || '').trim().toUpperCase();
  const cardPayment = String(filters.cardPayment ?? '').trim();
  const response = await axios.get(API_ENDPOINT, {
    params: {
      ...(branchId ? { branchId } : {}),
      page,
      size,
      ...(date ? { date } : {}),
      ...(username ? { username } : {}),
      ...(paymentMethod ? { paymentMethod } : {}),
      ...(!paymentMethod && (cardPayment === 'true' || cardPayment === 'false') ? { cardPayment } : {})
    }
  });

  return response.data;
};

export const deleteSale = async (saleId) =>
  axios.delete(`${API_ENDPOINT}/${saleId}`);

export const getSalesStats = async ({ startDate, endDate, branchId } = {}) => {
  const response = await axios.get(`${API_ENDPOINT}/stats`, {
    params: {
      startDate,
      endDate,
      ...(branchId ? { branchId } : {})
    }
  });
  return response.data;
};