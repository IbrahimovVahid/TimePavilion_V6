// Mock data for Connectteam clone

export const ADMIN_PIN = '1111';
export const USER_PIN = '2222';

export const mockUsers = {
  '1111': {
    id: 'admin-1',
    name: 'Admin User',
    role: 'admin',
    email: 'admin@company.com',
    avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=admin',
    department: 'Management',
    isActive: true
  },
  '2222': {
    id: 'user-1',
    name: 'John Smith',
    role: 'employee',
    email: 'john@company.com',
    avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=john',
    department: 'Operations',
    isActive: true
  }
};

export const mockEmployees = [
  {
    id: 'emp-1',
    name: 'John Smith',
    role: 'employee',
    email: 'john@company.com',
    avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=john',
    department: 'Operations',
    phone: '+1 234-567-8901',
    status: 'active',
    isActive: true
  },
  {
    id: 'emp-2',
    name: 'Sarah Johnson',
    role: 'employee',
    email: 'sarah@company.com',
    avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=sarah',
    department: 'Sales',
    phone: '+1 234-567-8902',
    status: 'active',
    isActive: true
  },
  {
    id: 'emp-3',
    name: 'Mike Wilson',
    role: 'employee',
    email: 'mike@company.com',
    avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=mike',
    department: 'Operations',
    phone: '+1 234-567-8903',
    status: 'active',
    isActive: false
  },
  {
    id: 'emp-4',
    name: 'Emily Davis',
    role: 'employee',
    email: 'emily@company.com',
    avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=emily',
    department: 'Customer Service',
    phone: '+1 234-567-8904',
    status: 'active',
    isActive: true
  },
  {
    id: 'emp-5',
    name: 'David Brown',
    role: 'employee',
    email: 'david@company.com',
    avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=david',
    department: 'Sales',
    phone: '+1 234-567-8905',
    status: 'active',
    isActive: false
  }
];

export const mockSchedules = [
  {
    id: 'sched-1',
    employeeId: 'emp-1',
    employeeName: 'John Smith',
    date: new Date().toISOString().split('T')[0],
    startTime: '09:00',
    endTime: '17:00',
    position: 'Floor Manager',
    location: 'Main Store'
  },
  {
    id: 'sched-2',
    employeeId: 'emp-2',
    employeeName: 'Sarah Johnson',
    date: new Date().toISOString().split('T')[0],
    startTime: '10:00',
    endTime: '18:00',
    position: 'Sales Associate',
    location: 'Main Store'
  },
  {
    id: 'sched-3',
    employeeId: 'emp-3',
    employeeName: 'Mike Wilson',
    date: new Date().toISOString().split('T')[0],
    startTime: '08:00',
    endTime: '16:00',
    position: 'Warehouse Staff',
    location: 'Warehouse'
  }
];

export const mockTimeEntries = [
  {
    id: 'time-1',
    employeeId: 'emp-1',
    employeeName: 'John Smith',
    date: new Date().toISOString().split('T')[0],
    clockIn: '09:05',
    clockOut: '17:10',
    totalHours: 8.08,
    status: 'completed'
  },
  {
    id: 'time-2',
    employeeId: 'emp-2',
    employeeName: 'Sarah Johnson',
    date: new Date().toISOString().split('T')[0],
    clockIn: '10:02',
    clockOut: null,
    totalHours: 0,
    status: 'active'
  }
];

export const mockTasks = [
  {
    id: 'task-1',
    title: 'Complete inventory check',
    description: 'Review and update inventory levels for all products',
    assignedTo: 'emp-1',
    assignedToName: 'John Smith',
    dueDate: new Date(Date.now() + 86400000).toISOString().split('T')[0],
    priority: 'high',
    status: 'in-progress',
    createdBy: 'Admin User',
    createdAt: new Date().toISOString()
  },
  {
    id: 'task-2',
    title: 'Train new employees',
    description: 'Conduct orientation for new hires',
    assignedTo: 'emp-2',
    assignedToName: 'Sarah Johnson',
    dueDate: new Date(Date.now() + 172800000).toISOString().split('T')[0],
    priority: 'medium',
    status: 'pending',
    createdBy: 'Admin User',
    createdAt: new Date().toISOString()
  },
  {
    id: 'task-3',
    title: 'Update customer database',
    description: 'Clean and update customer contact information',
    assignedTo: 'emp-4',
    assignedToName: 'Emily Davis',
    dueDate: new Date().toISOString().split('T')[0],
    priority: 'high',
    status: 'completed',
    createdBy: 'Admin User',
    createdAt: new Date(Date.now() - 86400000).toISOString()
  },
  {
    id: 'task-4',
    title: 'Prepare weekly report',
    description: 'Generate and submit weekly performance report',
    assignedTo: 'emp-1',
    assignedToName: 'John Smith',
    dueDate: new Date(Date.now() + 259200000).toISOString().split('T')[0],
    priority: 'low',
    status: 'pending',
    createdBy: 'Admin User',
    createdAt: new Date().toISOString()
  }
];

export const mockMessages = [
  {
    id: 'msg-1',
    senderId: 'admin-1',
    senderName: 'Admin User',
    senderAvatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=admin',
    message: 'Team meeting at 2 PM today. Please be on time!',
    timestamp: new Date(Date.now() - 3600000).toISOString(),
    type: 'announcement'
  },
  {
    id: 'msg-2',
    senderId: 'emp-2',
    senderName: 'Sarah Johnson',
    senderAvatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=sarah',
    message: 'Can someone help with the new POS system?',
    timestamp: new Date(Date.now() - 7200000).toISOString(),
    type: 'message'
  },
  {
    id: 'msg-3',
    senderId: 'emp-1',
    senderName: 'John Smith',
    senderAvatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=john',
    message: 'I can help you with that, Sarah. Let me know when you\'re free.',
    timestamp: new Date(Date.now() - 7000000).toISOString(),
    type: 'message'
  },
  {
    id: 'msg-4',
    senderId: 'emp-3',
    senderName: 'Mike Wilson',
    senderAvatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=mike',
    message: 'Warehouse inventory update completed ✓',
    timestamp: new Date(Date.now() - 10800000).toISOString(),
    type: 'message'
  }
];

export const mockAnnouncements = [
  {
    id: 'ann-1',
    title: 'New Company Policy',
    content: 'Please review the updated employee handbook in the documents section.',
    author: 'Admin User',
    date: new Date(Date.now() - 86400000).toISOString(),
    important: true
  },
  {
    id: 'ann-2',
    title: 'Holiday Schedule',
    content: 'The office will be closed next Monday for the public holiday.',
    author: 'Admin User',
    date: new Date(Date.now() - 172800000).toISOString(),
    important: false
  }
];
