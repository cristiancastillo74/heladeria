import axios from 'axios';
import { API_URL } from '../config/api';

const ROLES_URL = `${API_URL}/api/roles`;

export const getRoles = async () =>
  (await axios.get(ROLES_URL)).data;

export const getPermissions = async () =>
  (await axios.get(`${ROLES_URL}/permissions`)).data;

export const createRole = async (role) =>
  (await axios.post(ROLES_URL, role)).data;

export const updateRole = async (id, role) =>
  (await axios.put(`${ROLES_URL}/${id}`, role)).data;

export const deleteRole = async (id) =>
  axios.delete(`${ROLES_URL}/${id}`);
