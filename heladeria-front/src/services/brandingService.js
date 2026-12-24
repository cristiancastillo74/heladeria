import axios from 'axios';
import { API_URL } from '../config/api';

const BRANDING_URL = `${API_URL}/api/branding`;

export const getBranding = async () => {
  const response = await axios.get(BRANDING_URL);
  return response.data;
};

export const updateBranding = async (payload) => {
  const response = await axios.put(BRANDING_URL, payload);
  return response.data;
};
