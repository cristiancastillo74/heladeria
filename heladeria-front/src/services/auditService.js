import axios from 'axios';
import { API_URL } from '../config/api';

export const getAuditEvents = async (targetType, targetId) => {
  const response = await axios.get(
    `${API_URL}/api/audit/${encodeURIComponent(targetType)}/${encodeURIComponent(targetId)}`
  );
  return response.data;
};