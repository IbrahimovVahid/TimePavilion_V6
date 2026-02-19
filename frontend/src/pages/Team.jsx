import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { useTranslation } from 'react-i18next';
import Sidebar from '../components/Sidebar';
import LoadingSpinner from '../components/LoadingSpinner';
import OnlineStatusBadge, { RoleInfoButton } from '../components/OnlineStatusBadge';
import { Card, CardContent } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '../components/ui/dialog';
import { Badge } from '../components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
import { Users, Mail, Phone, MapPin, Loader2, Briefcase, Calendar, RefreshCw, User, Shield, Key, AlertTriangle, Flag } from 'lucide-react';
import { userAPI } from '../services/api';
import { useToast } from '../hooks/use-toast';

const Team = () => {
  const { user, setUser } = useAuth();
  const { toast } = useToast();
  const { t } = useTranslation();
  const [employees, setEmployees] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedEmployee, setSelectedEmployee] = useState(null);
  const [rolePopover, setRolePopover] = useState(null); // Track which employee's role popover is open
  const [isDetailDialogOpen, setIsDetailDialogOpen] = useState(false);
  const [isAvatarDialogOpen, setIsAvatarDialogOpen] = useState(false);
  const [isEditingContact, setIsEditingContact] = useState(false);
  const [editedEmail, setEditedEmail] = useState('');
  const [editedPhone, setEditedPhone] = useState('');
  const [currentAvatarOptions, setCurrentAvatarOptions] = useState([]);
  const [isEditingRole, setIsEditingRole] = useState(false);
  const [editedRole, setEditedRole] = useState('');
  const [editedDepartment, setEditedDepartment] = useState('');

  // Check if logged in user is Vahid (super admin)
  const isVahid = user.id === 'user-vahid';

  // Manually curated CLEARLY MALE avatars - tested and verified
  const maleAvatars = [
    'https://api.dicebear.com/7.x/avataaars/svg?seed=Aneka',  // #2 from test - clearly male
    'https://api.dicebear.com/7.x/avataaars/svg?seed=Bob',     // #3 from test - mustache
    'https://api.dicebear.com/7.x/avataaars/svg?seed=George',  // #4 from test - mustache
    'https://api.dicebear.com/7.x/avataaars/svg?seed=Max',     // #5 from test - beard
    'https://api.dicebear.com/7.x/avataaars/svg?seed=James',   // #8 from test - male features
    'https://api.dicebear.com/7.x/avataaars/svg?seed=Richard', // #12 from test - male features
    'https://api.dicebear.com/7.x/avataaars/svg?seed=Charlie',
    'https://api.dicebear.com/7.x/avataaars/svg?seed=Oliver',
    'https://api.dicebear.com/7.x/avataaars/svg?seed=Thomas',
    'https://api.dicebear.com/7.x/avataaars/svg?seed=Henry',
    'https://api.dicebear.com/7.x/avataaars/svg?seed=Alexander',
    'https://api.dicebear.com/7.x/avataaars/svg?seed=Sebastian'
  ];

  // Manually curated CLEARLY FEMALE avatars
  const femaleAvatars = [
    'https://api.dicebear.com/7.x/avataaars/svg?seed=Emma',
    'https://api.dicebear.com/7.x/avataaars/svg?seed=Olivia',
    'https://api.dicebear.com/7.x/avataaars/svg?seed=Ava',
    'https://api.dicebear.com/7.x/avataaars/svg?seed=Isabella',
    'https://api.dicebear.com/7.x/avataaars/svg?seed=Sophia',
    'https://api.dicebear.com/7.x/avataaars/svg?seed=Mia',
    'https://api.dicebear.com/7.x/avataaars/svg?seed=Charlotte',
    'https://api.dicebear.com/7.x/avataaars/svg?seed=Amelia',
    'https://api.dicebear.com/7.x/avataaars/svg?seed=Harper',
    'https://api.dicebear.com/7.x/avataaars/svg?seed=Evelyn',
    'https://api.dicebear.com/7.x/avataaars/svg?seed=Abigail',
    'https://api.dicebear.com/7.x/avataaars/svg?seed=Emily'
  ];

  useEffect(() => {
    loadEmployees();
    const interval = setInterval(() => loadEmployees(), 15000);
    return () => clearInterval(interval);
  }, []);

  const loadEmployees = async () => {
    try {
      setLoading(true);
      const usersData = await userAPI.getAll(true);
      // Sort by displayOrder field
      const sortedUsers = usersData.sort((a, b) => {
        const orderA = a.displayOrder || 999;
        const orderB = b.displayOrder || 999;
        return orderA - orderB;
      });
      setEmployees(sortedUsers);
    } catch (error) {
      console.error('Error loading employees:', error);
      toast({
        title: 'Error',
        description: 'Failed to load team members',
        variant: 'destructive'
      });
    } finally {
      setLoading(false);
    }
  };

  // Determine gender based on name
  const getGender = (name) => {
    const nameLower = name.toLowerCase();

    // Female names
    const femaleNames = ['samara'];

    // Male names
    const maleNames = ['arif', 'aydin', 'farid', 'rahman', 'vahid'];

    // Check if name matches any female name
    for (const femaleName of femaleNames) {
      if (nameLower.includes(femaleName)) {
        return 'female';
      }
    }

    // Check if name matches any male name
    for (const maleName of maleNames) {
      if (nameLower.includes(maleName)) {
        return 'male';
      }
    }

    // Default to male if not found
    return 'male';
  };

  // Generate 12 random avatars
  const generate12Avatars = () => {
    const avatars = [];
    const timestamp = Date.now();

    for (let i = 0; i < 12; i++) {
      const seed = `avatar-${timestamp}-${i}-${Math.random().toString(36).substring(7)}`;
      const avatarUrl = `https://api.dicebear.com/7.x/avataaars/svg?seed=${seed}`;
      avatars.push(avatarUrl);
    }

    return avatars;
  };

  const handleOpenAvatarSelection = (employee) => {
    setSelectedEmployee(employee);
    const avatarOptions = generate12Avatars();
    setCurrentAvatarOptions(avatarOptions);
    setIsAvatarDialogOpen(true);
  };

  const handleReloadAvatars = () => {
    if (selectedEmployee) {
      const newAvatarOptions = generate12Avatars();
      setCurrentAvatarOptions(newAvatarOptions);

      toast({
        title: 'Avatars Reloaded',
        description: 'Showing 12 new avatar options'
      });
    }
  };

  const handleEmployeeClick = (employee) => {
    setSelectedEmployee(employee);
    setEditedEmail(employee.email || '');
    setEditedPhone(employee.phone || '');
    setEditedRole(employee.role || 'employee');
    setEditedDepartment(employee.department || '');
    setIsEditingContact(false);
    setIsEditingRole(false);
    setIsDetailDialogOpen(true);
  };

  const handleSaveRoleAndDepartment = async () => {
    try {
      await userAPI.update(selectedEmployee.id, {
        role: editedRole,
        department: editedDepartment
      });

      // Update local state
      setEmployees(employees.map(emp =>
        emp.id === selectedEmployee.id
          ? { ...emp, role: editedRole, department: editedDepartment }
          : emp
      ));

      setSelectedEmployee({
        ...selectedEmployee,
        role: editedRole,
        department: editedDepartment
      });

      setIsEditingRole(false);

      toast({
        title: 'Success',
        description: 'Role and department updated successfully!'
      });
    } catch (error) {
      console.error('Error updating role/department:', error);
      toast({
        title: 'Error',
        description: 'Failed to update role and department',
        variant: 'destructive'
      });
    }
  };

  const handleAvatarSelect = async (avatarUrl) => {
    try {
      // Update avatar in backend
      await userAPI.update(selectedEmployee.id, { avatar: avatarUrl });

      // Update local state
      setEmployees(employees.map(emp =>
        emp.id === selectedEmployee.id ? { ...emp, avatar: avatarUrl } : emp
      ));

      // Update selected employee if viewing detail
      if (selectedEmployee) {
        setSelectedEmployee({ ...selectedEmployee, avatar: avatarUrl });
      }

      // If user is updating their own avatar, update auth context
      if (selectedEmployee.id === user.id) {
        const updatedUser = { ...user, avatar: avatarUrl };
        setUser(updatedUser);
        localStorage.setItem('user', JSON.stringify(updatedUser));
      }

      setIsAvatarDialogOpen(false);

      toast({
        title: 'Success',
        description: 'Avatar updated successfully!'
      });
    } catch (error) {
      console.error('Error updating avatar:', error);
      toast({
        title: 'Error',
        description: 'Failed to update avatar',
        variant: 'destructive'
      });
    }
  };

  const handleSaveContact = async () => {
    try {
      await userAPI.update(selectedEmployee.id, {
        email: editedEmail,
        phone: editedPhone
      });

      // Update local state
      setEmployees(employees.map(emp =>
        emp.id === selectedEmployee.id
          ? { ...emp, email: editedEmail, phone: editedPhone }
          : emp
      ));

      setSelectedEmployee({
        ...selectedEmployee,
        email: editedEmail,
        phone: editedPhone
      });

      // If user is updating their own info, update auth context
      if (selectedEmployee.id === user.id) {
        const updatedUser = { ...user, email: editedEmail, phone: editedPhone };
        setUser(updatedUser);
        localStorage.setItem('user', JSON.stringify(updatedUser));
      }

      setIsEditingContact(false);

      toast({
        title: 'Success',
        description: 'Contact information updated successfully!'
      });
    } catch (error) {
      console.error('Error updating contact:', error);
      toast({
        title: 'Error',
        description: 'Failed to update contact information',
        variant: 'destructive'
      });
    }
  };

  const handleToggleRedFlag = async (employee, reasonOverride = null) => {
    try {
      const nextFlag = !employee.redFlag;
      const nextReason = nextFlag
        ? (reasonOverride !== null ? reasonOverride : (window.prompt('What is blocking your work? (optional)') || ''))
        : '';

      const updatedEmployee = await userAPI.update(employee.id, {
        redFlag: nextFlag,
        redFlagNote: nextReason.trim(),
        redFlagRaisedAt: nextFlag ? new Date().toISOString() : null
      });

      setEmployees(prev => prev.map(emp => (
        emp.id === employee.id
          ? { ...emp, redFlag: updatedEmployee.redFlag, redFlagNote: updatedEmployee.redFlagNote, redFlagRaisedAt: updatedEmployee.redFlagRaisedAt }
          : emp
      )));

      if (selectedEmployee?.id === employee.id) {
        setSelectedEmployee(prev => ({
          ...prev,
          redFlag: updatedEmployee.redFlag,
          redFlagNote: updatedEmployee.redFlagNote,
          redFlagRaisedAt: updatedEmployee.redFlagRaisedAt
        }));
      }

      if (employee.id === user.id) {
        const updatedUser = {
          ...user,
          redFlag: updatedEmployee.redFlag,
          redFlagNote: updatedEmployee.redFlagNote,
          redFlagRaisedAt: updatedEmployee.redFlagRaisedAt
        };
        setUser(updatedUser);
        localStorage.setItem('user', JSON.stringify(updatedUser));
      }

      toast({
        title: updatedEmployee.redFlag ? 'Red Flag Raised' : 'Red Flag Cleared',
        description: updatedEmployee.redFlag
          ? 'Your warning is now visible across the app.'
          : 'Warning has been removed.'
      });
    } catch (error) {
      console.error('Error toggling red flag:', error);
      toast({
        title: 'Error',
        description: 'Failed to update red flag status',
        variant: 'destructive'
      });
    }
  };

  /* PIN-RELATED CODE - SAVED FOR FUTURE USE
  // PIN display and management
  <div className="flex items-center gap-3 text-sm">
    <Mail className="w-4 h-4 text-gray-400" />
    <span className="text-gray-600">PIN: {employee.pin}</span>
  </div>
  */

  if (loading) {
    return <LoadingSpinner />;
  }

  return (
    <div className="flex h-screen bg-[#E0DDD2]/20 dark:from-gray-900 dark:to-gray-900">
      <Sidebar />
      <div className="flex-1 overflow-auto">
        <div className="p-8">
          {/* Header */}
          <div className="mb-8">
            <div className="flex items-center gap-3 mb-2">
              <div className="bg-[#481619] p-3 rounded-xl">
                <Users className="w-8 h-8 text-white" />
              </div>
              <div>
                <h1 className="text-3xl font-bold text-gray-900">{t('team.title')}</h1>
                <p className="text-gray-500 mt-1">Meet your amazing team members</p>
              </div>
            </div>
          </div>

          {/* Team Members Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
            {employees.map((employee) => (
              <Card
                key={employee.id}
                onClick={() => handleEmployeeClick(employee)}
                className="group hover:shadow-2xl transition-all duration-300 hover:-translate-y-2 cursor-pointer border-2 hover:border-[#6078EA] overflow-hidden"
              >
                <div className="h-32 bg-[#481619]" />
                <CardContent className="p-6 -mt-16">
                  <div className="text-center">
                    {/* Avatar */}
                    <div className="relative inline-block mb-4">
                      <div className="relative">
                        <img
                          src={employee.avatar}
                          alt={employee.name}
                          className="w-32 h-32 rounded-full mx-auto border-4 border-white shadow-xl group-hover:scale-110 transition-transform duration-300"
                        />
                        {/* Online Status on Avatar */}
                        <div className="absolute bottom-2 right-2">
                          <OnlineStatusBadge userId={employee.id} size="lg" />
                        </div>
                      </div>

                      {/* Change Avatar Button - Only for own profile */}
                      {employee.id === user.id && (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleOpenAvatarSelection(employee);
                          }}
                          className="absolute -bottom-2 left-1/2 -translate-x-1/2 bg-white text-[#6078EA] p-2 rounded-full shadow-lg hover:bg-[#6078EA] hover:text-white transition-all border-2 border-[#E0DDD2]"
                          title="Change avatar"
                        >
                          <RefreshCw className="w-4 h-4" />
                        </button>
                      )}
                    </div>

                    {/* Name and Role Info */}
                    <div className="flex items-center gap-2 justify-center mb-1">
                      <h3 className="text-xl font-bold text-gray-900">{employee.name}</h3>
                      <div className="relative">
                        <RoleInfoButton
                          role={employee.role}
                          onClick={(e) => {
                            e.stopPropagation();
                            setRolePopover(rolePopover === employee.id ? null : employee.id);
                          }}
                        />
                        {rolePopover === employee.id && (
                          <div className="absolute top-full mt-2 left-1/2 transform -translate-x-1/2 z-50">
                            <div className="bg-gray-900 text-white text-xs px-3 py-2 rounded-lg shadow-lg whitespace-nowrap">
                              {employee.role === 'admin' ? t('team.administrator') : t('team.teamMember')}
                              <div className="absolute -top-1 left-1/2 transform -translate-x-1/2 w-2 h-2 bg-gray-900 rotate-45"></div>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>

                    <p className="text-sm text-gray-600 mb-3">{employee.department}</p>
                    {employee.redFlag && (
                      <div className="mb-3 inline-flex items-center gap-1.5 rounded-full bg-red-100 px-3 py-1 text-xs font-semibold text-red-700">
                        <AlertTriangle className="w-3.5 h-3.5" />
                        Red Flag
                      </div>
                    )}

                    {/* Quick Info */}
                    <div className="space-y-2 text-sm text-left mt-4">
                      <div className="flex items-center gap-2 text-gray-600">
                        <Briefcase className="w-4 h-4 text-[#6078EA]" />
                        <span className="truncate">{employee.department || 'No Department'}</span>
                      </div>
                      <div className="flex items-center gap-2 text-gray-600">
                        <Phone className="w-4 h-4 text-[#481619]" />
                        <span className="truncate">{employee.phone || 'No phone'}</span>
                      </div>
                      <div className="flex items-center gap-2 text-gray-600">
                        <Mail className="w-4 h-4 text-red-500" />
                        <span className="truncate text-xs">{employee.email || 'No email'}</span>
                      </div>
                    </div>

                    {/* View Details Button */}
                    <Button
                      onClick={(e) => {
                        e.stopPropagation();
                        handleEmployeeClick(employee);
                      }}
                      variant="outline"
                      className="w-full mt-4 group-hover:bg-[#6078EA] group-hover:text-white transition-all"
                    >
                      View Details
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </div>

      {/* Employee Detail Dialog */}
      {selectedEmployee && (
        <Dialog open={isDetailDialogOpen} onOpenChange={setIsDetailDialogOpen}>
          <DialogContent className="max-w-2xl">
            <DialogHeader>
              <DialogTitle className="text-2xl">Team Member Profile</DialogTitle>
            </DialogHeader>

            <div className="space-y-6 pt-4">
              {/* Profile Header */}
              <div className="flex items-start gap-6 p-6 bg-gray-50 rounded-xl border-2 border-gray-100">
                <div className="relative">
                  <img
                    src={selectedEmployee.avatar}
                    alt={selectedEmployee.name}
                    className="w-32 h-32 rounded-full border-4 border-white shadow-lg"
                  />
                  {/* Online Status on Avatar */}
                  <div className="absolute bottom-2 right-2">
                    <OnlineStatusBadge userId={selectedEmployee.id} size="lg" />
                  </div>
                </div>

                <div className="flex-1">
                  <div className="flex items-center gap-2 mb-2">
                    <h2 className="text-2xl font-bold text-gray-900">{selectedEmployee.name}</h2>
                    <div className="relative">
                      <RoleInfoButton
                        role={selectedEmployee.role}
                        onClick={(e) => {
                          e.stopPropagation();
                          setRolePopover(rolePopover === 'detail' ? null : 'detail');
                        }}
                      />
                      {rolePopover === 'detail' && (
                        <div className="absolute top-full mt-2 left-1/2 transform -translate-x-1/2 z-50">
                          <div className="bg-gray-900 text-white text-xs px-3 py-2 rounded-lg shadow-lg whitespace-nowrap">
                            {selectedEmployee.role === 'admin' ? 'Administrator' : 'Team Member'}
                            <div className="absolute -top-1 left-1/2 transform -translate-x-1/2 w-2 h-2 bg-gray-900 rotate-45"></div>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                  <p className="text-gray-600 text-sm">{selectedEmployee.department}</p>
                  {selectedEmployee.redFlag && (
                    <div className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2">
                      <p className="text-xs font-semibold text-red-700">Red Flag Active</p>
                      {selectedEmployee.redFlagNote && (
                        <p className="mt-1 text-xs text-red-700/90">{selectedEmployee.redFlagNote}</p>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* Details Grid */}
              <div className="grid grid-cols-2 gap-4">
                {/* Vahid Special: Role Management */}
                {isVahid && (
                  <div className="p-4 bg-white rounded-lg col-span-2 border-2 border-gray-200">
                    <div className="flex items-center gap-2 mb-2">
                      <Shield className="w-5 h-5 text-gray-900" />
                      <span className="font-semibold text-gray-900">Role & Department (Vahid Only)</span>
                    </div>
                    {isEditingRole ? (
                      <div className="space-y-3 mt-3">
                        <div>
                          <label className="text-sm font-medium mb-1 block">Role</label>
                          <Select value={editedRole} onValueChange={setEditedRole}>
                            <SelectTrigger className="h-10">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="admin">Admin</SelectItem>
                              <SelectItem value="employee">Team Member</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                        <div>
                          <label className="text-sm font-medium mb-1 block">Department</label>
                          <Input
                            value={editedDepartment}
                            onChange={(e) => setEditedDepartment(e.target.value)}
                            placeholder="Enter department"
                            className="h-10"
                          />
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-2 mt-2">
                        <p className="text-gray-700">
                          <span className="font-medium">Role:</span> {selectedEmployee.role === 'admin' ? 'Administrator' : 'Team Member'}
                        </p>
                        <p className="text-gray-700">
                          <span className="font-medium">Department:</span> {selectedEmployee.department}
                        </p>
                      </div>
                    )}
                  </div>
                )}

                {/* Vahid Special: PIN Display */}
                {isVahid && (
                  <div className="p-4 bg-white rounded-lg col-span-2 border-2 border-gray-200">
                    <div className="flex items-center gap-2 mb-2">
                      <Key className="w-5 h-5 text-gray-900" />
                      <span className="font-semibold text-gray-900">Default PIN (Vahid Only)</span>
                    </div>
                    <p className="text-gray-700 font-mono text-lg">
                      {selectedEmployee.pin}
                    </p>
                  </div>
                )}

                <div className="p-4 bg-white rounded-lg border-2 border-gray-200">
                  <div className="flex items-center gap-2 mb-2">
                    <Briefcase className="w-5 h-5 text-gray-900" />
                    <span className="font-semibold text-gray-900">Department</span>
                  </div>
                  <p className="text-gray-700">{selectedEmployee.department || 'Not assigned'}</p>
                </div>

                <div className="p-4 bg-white rounded-lg border-2 border-gray-200">
                  <div className="flex items-center gap-2 mb-2">
                    <Phone className="w-5 h-5 text-gray-900" />
                    <span className="font-semibold text-gray-900">Phone</span>
                  </div>
                  {isEditingContact && selectedEmployee.id === user.id ? (
                    <Input
                      value={editedPhone}
                      onChange={(e) => setEditedPhone(e.target.value)}
                      placeholder="Enter phone number"
                      className="h-9"
                    />
                  ) : (
                    <p className="text-gray-700">{selectedEmployee.phone || 'Not provided'}</p>
                  )}
                </div>

                <div className="p-4 bg-white rounded-lg col-span-2 border-2 border-gray-200">
                  <div className="flex items-center gap-2 mb-2">
                    <Mail className="w-5 h-5 text-gray-900" />
                    <span className="font-semibold text-gray-900">Email</span>
                  </div>
                  {isEditingContact && selectedEmployee.id === user.id ? (
                    <Input
                      value={editedEmail}
                      onChange={(e) => setEditedEmail(e.target.value)}
                      placeholder="Enter email address"
                      type="email"
                      className="h-9"
                    />
                  ) : (
                    <p className="text-gray-700 text-sm">{selectedEmployee.email || 'Not provided'}</p>
                  )}
                </div>

                <div className="p-4 bg-orange-50 rounded-lg col-span-2">
                  <div className="flex items-center gap-2 mb-2">
                    <Calendar className="w-5 h-5 text-orange-600" />
                    <span className="font-semibold text-gray-900">Status</span>
                  </div>
                  <p className="text-gray-700">{selectedEmployee.status || 'Active'}</p>
                </div>
              </div>

              {/* Actions */}
              <div className="flex gap-3 pt-4">
                {selectedEmployee.id === user.id && (
                  <>
                    {isEditingContact ? (
                      <>
                        <Button
                          onClick={handleSaveContact}
                          className="flex-1 bg-[#481619] hover:bg-green-700 text-white"
                        >
                          Save Changes
                        </Button>
                        <Button
                          variant="outline"
                          onClick={() => {
                            setIsEditingContact(false);
                            setEditedEmail(selectedEmployee.email || '');
                            setEditedPhone(selectedEmployee.phone || '');
                          }}
                          className="flex-1"
                        >
                          Cancel
                        </Button>
                      </>
                    ) : (
                      <>
                        <Button
                          onClick={() => handleOpenAvatarSelection(selectedEmployee)}
                          className="flex-1 bg-gray-900 hover:bg-gray-800 text-white"
                        >
                          <RefreshCw className="w-4 h-4 mr-2" />
                          Change Avatar
                        </Button>
                        <Button
                          onClick={() => setIsEditingContact(true)}
                          variant="outline"
                          className="flex-1"
                        >
                          Edit Contact
                        </Button>
                      </>
                    )}
                  </>
                )}

                {(selectedEmployee.id === user.id || isVahid) && (
                  <Button
                    onClick={() => handleToggleRedFlag(selectedEmployee)}
                    variant={selectedEmployee.redFlag ? 'destructive' : 'outline'}
                    className="flex-1"
                  >
                    <Flag className="w-4 h-4 mr-2" />
                    {selectedEmployee.redFlag ? 'Unraise Red Flag' : 'Raise Red Flag'}
                  </Button>
                )}

                {/* Vahid Special: Role & Department Edit */}
                {isVahid && selectedEmployee.id !== user.id && (
                  <>
                    {isEditingRole ? (
                      <>
                        <Button
                          onClick={handleSaveRoleAndDepartment}
                          className="flex-1 bg-[#481619] hover:bg-green-700 text-white"
                        >
                          <Shield className="w-4 h-4 mr-2" />
                          Save Role & Department
                        </Button>
                        <Button
                          variant="outline"
                          onClick={() => {
                            setIsEditingRole(false);
                            setEditedRole(selectedEmployee.role);
                            setEditedDepartment(selectedEmployee.department);
                          }}
                          className="flex-1"
                        >
                          Cancel
                        </Button>
                      </>
                    ) : (
                      <Button
                        onClick={() => setIsEditingRole(true)}
                        className="flex-1 bg-gray-900 hover:bg-gray-800 text-white"
                      >
                        <Shield className="w-4 h-4 mr-2" />
                        Edit Role & Department
                      </Button>
                    )}
                  </>
                )}

                {selectedEmployee.id !== user.id && !isVahid && (
                  <Button
                    variant="outline"
                    onClick={() => setIsDetailDialogOpen(false)}
                    className="w-full"
                  >
                    Close
                  </Button>
                )}
              </div>
            </div>
          </DialogContent>
        </Dialog>
      )}

      {/* Avatar Selection Dialog */}
      {selectedEmployee && (
        <Dialog open={isAvatarDialogOpen} onOpenChange={setIsAvatarDialogOpen}>
          <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle className="text-2xl flex items-center gap-2 justify-between">
                <div className="flex items-center gap-2">
                  <User className="w-6 h-6 text-[#6078EA]" />
                  Choose Your Avatar
                </div>
                <Button
                  onClick={handleReloadAvatars}
                  variant="outline"
                  size="sm"
                  className="gap-2"
                >
                  <RefreshCw className="w-4 h-4" />
                  Reload
                </Button>
              </DialogTitle>
            </DialogHeader>

            <div className="space-y-4 pt-4">
              <p className="text-gray-600 text-center">
                Click on any avatar to select it, or click "Reload" to see 12 new options
              </p>

              <div className="grid grid-cols-4 gap-6 p-4">
                {currentAvatarOptions.map((avatarUrl, index) => (
                  <div
                    key={index}
                    onClick={() => handleAvatarSelect(avatarUrl)}
                    className="group relative cursor-pointer"
                  >
                    <div className="aspect-square rounded-full border-4 border-gray-300 hover:border-blue-500 transition-all hover:scale-110 shadow-lg overflow-hidden bg-white">
                      <img
                        src={avatarUrl}
                        alt={`Avatar ${index + 1}`}
                        className="w-full h-full object-cover"
                        loading="eager"
                      />
                    </div>
                    <div className="absolute inset-0 bg-[#6078EA] bg-opacity-0 group-hover:bg-opacity-20 rounded-full transition-all flex items-center justify-center">
                      <span className="text-white font-bold opacity-0 group-hover:opacity-100 text-lg drop-shadow-lg">
                        ✓
                      </span>
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex gap-3 pt-4">
                <Button
                  variant="outline"
                  onClick={() => setIsAvatarDialogOpen(false)}
                  className="w-full"
                >
                  Cancel
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
};

export default Team;
